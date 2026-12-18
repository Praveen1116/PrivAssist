import math
import re
import threading
from collections import Counter
from pathlib import Path

import chromadb
from pypdf import PdfReader

ROOT_DIR = Path(__file__).resolve().parent.parent
CHROMA_PATH = str(ROOT_DIR / "chroma_db")
COLLECTION_NAME = "privassist_policies"
DEFAULT_PDF = str(ROOT_DIR / "data" / "Privacy.pdf")
DEFAULT_HR_MD = str(ROOT_DIR / "data" / "hr_policy_handbook.md")

_CORPUS_CACHE: list[dict] = []
_RAG_LOCK = threading.Lock()


def _tokenize(text: str) -> list[str]:
    return re.findall(r"[a-z0-9_]+(?:\.[0-9]+)?", text.lower())


def _chunk_policy_text(full_text: str, source: str) -> list[dict]:
    """Splits policy text into Section and sub-clause (e.g. 7.1, 12.1) chunks."""
    chunks = []
    for i, sec in enumerate(re.split(r"\n(?=(?:\s*)Section \d+:)", full_text)):
        sec = sec.strip()
        if not sec or not sec.startswith("Section "):
            continue
        sec_title = sec.split("\n")[0].strip()
        sec_num = re.search(r"Section (\d+):", sec_title).group(1)

        sub_chunks = re.split(r"\n(?=(?:\s*)\d+\.\d+ )", sec)
        if len(sub_chunks) > 1:
            for j, sc in enumerate(sub_chunks):
                sc = sc.strip()
                if not sc:
                    continue
                header = sc.split("\n")[0].strip()
                chunks.append({
                    "id": f"{source}_s{sec_num}_{j}",
                    "text": sc,
                    "header": header,
                    "section": sec_title,
                    "source": source,
                })
        else:
            chunks.append({
                "id": f"{source}_s{sec_num}",
                "text": sec,
                "header": sec_title,
                "section": sec_title,
                "source": source,
            })
    return chunks


def _load_corpus(pdf_path: str = DEFAULT_PDF, hr_path: str = DEFAULT_HR_MD) -> list[dict]:
    chunks = []
    if Path(pdf_path).exists():
        pdf_text = "\n".join(p.extract_text() or "" for p in PdfReader(pdf_path).pages)
        chunks.extend(_chunk_policy_text(pdf_text, "dpdp"))
    if Path(hr_path).exists():
        hr_text = Path(hr_path).read_text(encoding="utf-8")
        chunks.extend(_chunk_policy_text(hr_text, "hr"))
    for c in chunks:
        c["tokens"] = _tokenize(c["text"])
    return chunks


def _bm25_rank(query: str, docs: list[dict], k1: float = 1.5, b: float = 0.75) -> list[str]:
    q_tokens = _tokenize(query)
    if not docs or not q_tokens:
        return []
    n = len(docs)
    avg_dl = sum(len(d["tokens"]) for d in docs) / n
    df = Counter(t for d in docs for t in set(d["tokens"]))

    scored = []
    for d in docs:
        tf = Counter(d["tokens"])
        dl = len(d["tokens"])
        score = 0.0
        for t in q_tokens:
            if t not in tf:
                continue
            idf = math.log((n - df[t] + 0.5) / (df[t] + 0.5) + 1.0)
            freq = tf[t]
            score += idf * (freq * (k1 + 1)) / (freq + k1 * (1 - b + b * dl / avg_dl))
        scored.append((score, d["id"]))
    scored.sort(key=lambda x: x[0], reverse=True)
    return [doc_id for score, doc_id in scored if score > 0]


def load_and_index_policy(pdf_path: str = DEFAULT_PDF, hr_path: str = DEFAULT_HR_MD) -> chromadb.Collection:
    """Indexes Privacy.pdf and HR Handbook into ChromaDB (HNSW) and refreshes BM25 cache."""
    global _CORPUS_CACHE
    with _RAG_LOCK:
        if not _CORPUS_CACHE:
            _CORPUS_CACHE = _load_corpus(pdf_path, hr_path)

        client = chromadb.PersistentClient(path=CHROMA_PATH)
        collection = client.get_or_create_collection(
            name=COLLECTION_NAME, metadata={"hnsw:space": "cosine"}
        )

        if collection.count() != len(_CORPUS_CACHE) and _CORPUS_CACHE:
            collection.upsert(
                documents=[c["text"] for c in _CORPUS_CACHE],
                ids=[c["id"] for c in _CORPUS_CACHE],
                metadatas=[{"header": c["header"], "section": c["section"], "source": c["source"]} for c in _CORPUS_CACHE],
            )
        return collection


def search_policy(query: str, n_results: int = 2) -> list[dict]:
    """Hybrid RAG search combining ChromaDB HNSW (dense) + BM25 (sparse) via RRF."""
    collection = load_and_index_policy()
    by_id = {c["id"]: c for c in _CORPUS_CACHE}

    top_k = min(max(n_results * 4, 8), len(_CORPUS_CACHE))
    dense = collection.query(query_texts=[query], n_results=top_k)
    dense_ids = dense["ids"][0] if dense["ids"] else []
    bm25_ids = _bm25_rank(query, _CORPUS_CACHE)[:top_k]

    rrf_scores: dict[str, float] = {}
    for rank, doc_id in enumerate(dense_ids, start=1):
        rrf_scores[doc_id] = rrf_scores.get(doc_id, 0.0) + 1.0 / (60 + rank)
    for rank, doc_id in enumerate(bm25_ids, start=1):
        rrf_scores[doc_id] = rrf_scores.get(doc_id, 0.0) + 1.0 / (60 + rank)

    ranked_ids = sorted(rrf_scores, key=rrf_scores.get, reverse=True)[:n_results]
    return [
        {
            "id": doc_id,
            "header": by_id[doc_id]["header"],
            "section": by_id[doc_id]["section"],
            "source": by_id[doc_id]["source"],
            "score": round(rrf_scores[doc_id], 4),
            "text": by_id[doc_id]["text"],
        }
        for doc_id in ranked_ids
    ]


if __name__ == "__main__":
    queries = [
        "billing invoices statutory retention 7 years",
        "maker checker invoice_create invoice_approve SoD",
        "offboarding revoke SaaS seats license cost reclamation",
        "cross-employee peer PAN Aadhaar salary CTC isolation",
    ]
    for q in queries:
        hit = search_policy(q, n_results=1)[0]
        print(f"[{hit['source']} | {hit['id']} | rrf={hit['score']}] {hit['header']}")
