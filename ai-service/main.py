from __future__ import annotations

import os
import re
from contextlib import asynccontextmanager
from functools import lru_cache
from typing import List, Optional

import numpy as np
from fastapi import Depends, FastAPI, Header, HTTPException, status
from pydantic import BaseModel, Field
from sentence_transformers import SentenceTransformer
from transformers import pipeline

CORE_PILLARS = ["Technology", "Finance", "Mathematics"]
PILLAR_MAP = {
    "Technology": "Tech",
    "Finance": "Finance",
    "Mathematics": "Math",
}

PILLAR_ANCHORS = {
    "Technology": [
        "software engineering, programming languages, Rust, Python, C++, compilers, operating systems, Linux kernel",
        "databases, DBMS, PostgreSQL, SQL, B-Tree indexing, distributed systems, cloud computing, AWS, microservices",
        "artificial intelligence, machine learning, large language models, transformers, self-attention, neural networks",
        "cybersecurity, encryption, network security, data structures and algorithms, quantum computing",
    ],
    "Finance": [
        "quantitative finance, algorithmic trading, order book matching engine, high-frequency trading, market microstructure",
        "portfolio optimization, Kelly criterion, asset allocation, Sharpe ratio, volatility, risk management",
        "stock markets, equity valuation, options pricing, Black-Scholes, derivatives, bonds, macroeconomics",
        "cryptocurrency, bitcoin, blockchain, decentralized finance, liquidity, arbitrage",
    ],
    "Mathematics": [
        "calculus, differential equations, optimization, gradient descent, convex analysis",
        "linear algebra, matrices, eigenvalues, vector spaces, tensor operations, complexity analysis",
        "probability theory, statistics, stochastic calculus, Brownian motion, Bayesian inference",
        "number theory, modular arithmetic, cryptography, lattice problems, Fourier transform, discrete math",
    ],
}

SUBTOPIC_ANCHORS = {
    "Artificial Intelligence": "artificial intelligence, machine learning, deep learning, neural networks, transformers, self-attention, large language models, PyTorch",
    "Algotrading": "algorithmic trading, order book matching engine, low latency trading, execution systems, market making, high-frequency trading",
    "Quantitative Finance": "quantitative finance, portfolio optimization, Kelly criterion, option pricing, Black-Scholes, Sharpe ratio, stochastic drift, volatility",
    "Crypto & Blockchain": "cryptocurrency, bitcoin, ethereum, blockchain, smart contracts, decentralized finance, consensus",
    "Markets & Investing": "stock markets, equities, bonds, macroeconomics, valuation, discounted cash flow, interest rates",
    "Cybersecurity": "cybersecurity, lattice cryptography, RSA, encryption, post-quantum security, authentication, vulnerabilities",
    "Cloud & AWS": "cloud computing, AWS, containers, Kubernetes, serverless, load balancing, infrastructure",
    "Quantum Computing": "quantum computing, qubits, Shor's algorithm, quantum Fourier transform, quantum gates",
    "Databases & DBMS": "databases, DBMS, PostgreSQL, SQL, B-Tree indexing, page splits, write-ahead logging, ACID transactions",
    "Operating Systems": "operating systems, Linux kernel, memory management, page cache, threads, scheduling, syscalls",
    "Data Structures & Algorithms": "data structures, algorithms, trees, graphs, hash maps, dynamic programming, big-O time complexity",
    "Software Engineering": "software engineering, system design, Rust, Python, TypeScript, APIs, testing, architecture",
    "Probability & Statistics": "probability theory, statistics, expectation, variance, distributions, stochastic calculus, Bayesian inference",
    "Linear Algebra": "linear algebra, matrices, matrix multiplication, eigenvalues, vectors, dot product, tensor dimensions",
    "Calculus & Optimization": "calculus, derivatives, integrals, partial differential equations, convex optimization, gradient descent",
    "Distributed Systems": "distributed systems, consensus, replication, fault tolerance, partitioning, latency",
}
SUBTOPICS = list(SUBTOPIC_ANCHORS.keys())

PILLAR_THRESHOLD = 0.36
MIN_BODY_WORDS = 20
MIN_BODY_CHARS = 100
PROFANITY_OR_SPAM = {
    "shit", "shits", "fuck", "fucking", "bitch", "asshole", "damn", "crap",
    "asdf", "qwerty", "lorem", "ipsum", "blah", "wow123", "test123",
}


class AnalyzeRequest(BaseModel):
    title: str = Field(..., max_length=300)
    content: str = Field(..., max_length=120_000)
    user_pillars: Optional[List[str]] = Field(default=None, max_length=5)


class AnalyzeResponse(BaseModel):
    accepted: bool
    pillars: List[str]
    pillar_scores: dict[str, float]
    tags: List[str]
    tldr: List[str]
    embedding: List[float]
    reason: Optional[str] = None


class EmbedRequest(BaseModel):
    text: str = Field(..., max_length=5000)


class EmbedResponse(BaseModel):
    embedding: List[float]


class SpeechRequest(BaseModel):
    title: str = Field(..., max_length=300)
    content: str = Field(..., max_length=120_000)


class SpeechResponse(BaseModel):
    sentences: List[str]


models: dict = {}


@asynccontextmanager
async def lifespan(app: FastAPI):
    models["classifier"] = pipeline(
        "zero-shot-classification",
        model="typeform/distilbert-base-uncased-mnli",
    )
    embedder = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2")
    models["embedder"] = embedder
    models["anchor_embs"] = {
        label: [embedder.encode([desc], normalize_embeddings=True)[0] for desc in descs]
        for label, descs in PILLAR_ANCHORS.items()
    }
    models["subtopic_embs"] = embedder.encode(
        list(SUBTOPIC_ANCHORS.values()), normalize_embeddings=True
    )
    yield
    models.clear()


app = FastAPI(title="TechFinMath AI Service", lifespan=lifespan)


def verify_service_secret(x_ai_secret: Optional[str] = Header(default=None)):
    expected = os.environ.get("AI_SERVICE_SECRET")
    if expected and x_ai_secret != expected:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid AI service secret.",
        )


def strip_markdown(text: str) -> str:
    text = re.sub(r"```[\s\S]*?```", " ", text)
    text = re.sub(r"!\[([^\]]*)\]\([^)]+\)", r" \1 ", text)
    text = re.sub(r"\[([^\]]+)\]\([^)]+\)", r" \1 ", text)
    text = re.sub(r"https?://\S+", " ", text)
    text = re.sub(r"^#{1,6}\s+.*$", " ", text, flags=re.MULTILINE)
    text = re.sub(r"\$\$[\s\S]*?\$\$", " ", text)
    text = re.sub(r"\$[^\$]+\$", " ", text)
    text = re.sub(r"[#*`>\[\]()_~\\{}]", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def prose_for_tldr(text: str) -> str:
    text = re.sub(r"```[\s\S]*?```", " ", text)
    text = re.sub(r"!\[([^\]]*)\]\([^)]+\)", " ", text)
    text = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", text)
    text = re.sub(r"https?://\S+", " ", text)
    text = re.sub(r"^#{1,6}\s+.*$", " ", text, flags=re.MULTILINE)
    text = re.sub(r"\$\$[\s\S]*?\$\$", " ", text)
    text = re.sub(r"\$([^\$]+)\$", lambda m: re.sub(r"\\[a-zA-Z]+|[{}^_]", "", m.group(1)), text)
    text = re.sub(r"[#*`>\[\]()_~]", "", text)
    text = re.sub(r"\s+([,.;:])", r"\1", text)
    text = re.sub(r",\s*,+", ",", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def check_quality(title: str, clean_body: str) -> Optional[str]:
    title_clean = title.strip()
    title_words = re.findall(r"[a-zA-Z0-9]+", title_clean.lower())
    alpha_chars = sum(c.isalpha() for c in title_clean)

    if len(title_words) < 2 or alpha_chars < 6:
        return "Title is too short or lacks meaningful words. Please provide a clear, descriptive title."

    if any(w in PROFANITY_OR_SPAM for w in title_words):
        return "Title contains inappropriate or low-quality placeholder text. Please revise your title."

    body_words = re.findall(r"[a-zA-Z0-9]+", clean_body.lower())
    if len(body_words) < MIN_BODY_WORDS or len(clean_body) < MIN_BODY_CHARS:
        return (
            f"Article body is too short ({len(body_words)} words). "
            f"Please write at least {MIN_BODY_WORDS} words of substantive Tech, Finance, or Math content."
        )

    if any(w in PROFANITY_OR_SPAM for w in body_words):
        return "Article body contains inappropriate or placeholder text. Please revise before publishing."

    unique_ratio = len(set(body_words)) / len(body_words)
    if unique_ratio < 0.35:
        return "Article body appears overly repetitive or spam-like. Please write original technical content."

    return None


def chunk_text(text: str, chunk_size: int = 1200, overlap: int = 200, max_chunks: int = 8) -> List[str]:
    if len(text) <= chunk_size:
        return [text] if text else [""]
    chunks: List[str] = []
    step = max(1, chunk_size - overlap)
    for start in range(0, len(text), step):
        chunks.append(text[start : start + chunk_size])
        if len(chunks) >= max_chunks or start + chunk_size >= len(text):
            break
    return chunks


def extract_tldr(raw_content: str, embedder: SentenceTransformer, doc_emb: np.ndarray, max_bullets: int = 3) -> List[str]:
    clean_prose = prose_for_tldr(raw_content)
    sentences = [
        s.strip()
        for s in re.split(r"(?<=[.!?])\s+", clean_prose)
        if len(s.strip()) >= 35
    ]
    if not sentences:
        return [clean_prose[:180] + ("..." if len(clean_prose) > 180 else "")] if clean_prose else []

    if len(sentences) <= max_bullets:
        return sentences

    if len(sentences) > 60:
        indices = np.linspace(0, len(sentences) - 1, 60, dtype=int)
        sampled = [sentences[i] for i in indices]
    else:
        sampled = sentences

    sent_embs = embedder.encode(sampled, normalize_embeddings=True)
    scores = sent_embs @ doc_emb

    top_indices = sorted(np.argsort(scores)[-max_bullets:].tolist())
    return [sampled[i] for i in top_indices]


def latex_to_spoken(expr: str) -> str:
    s = expr.strip()
    replacements = [
        (r"\\text\{([^}]*)\}", r"\1"),
        (r"\\mathbf\{([^}]*)\}", r"\1"),
        (r"\\frac\{([^}]*)\}\{([^}]*)\}", r"\1 over \2"),
        (r"\\sqrt\{([^}]*)\}", r"square root of \1"),
        (r"\\sum", " the sum "),
        (r"\\int", " the integral "),
        (r"\\infty", " infinity "),
        (r"\\mu", " mu "),
        (r"\\sigma", " sigma "),
        (r"\\alpha", " alpha "),
        (r"\\beta", " beta "),
        (r"\\gamma", " gamma "),
        (r"\\theta", " theta "),
        (r"\\lambda", " lambda "),
        (r"\\pi", " pi "),
        (r"\\approx", " approximately "),
        (r"\\equiv", " congruent to "),
        (r"\\le", " less than or equal to "),
        (r"\\ge", " greater than or equal to "),
        (r"\\times", " times "),
        (r"\\cdot", " dot "),
        (r"\\pm", " plus or minus "),
        (r"\\pmod\s*([a-zA-Z0-9]+)", r" modulo \1 "),
        (r"\\bmod", " modulo "),
        (r"\\log", " log "),
        (r"\\gcd", " greatest common divisor "),
        (r"\^2\b", " squared"),
        (r"\^3\b", " cubed"),
        (r"\^\{([^}]*)\}", r" to the power of \1"),
        (r"_\{([^}]*)\}", r" sub \1"),
        (r"[_\\{}]", " "),
    ]
    for pat, rep in replacements:
        s = re.sub(pat, rep, s)
    return re.sub(r"\s+", " ", s).strip()


def markdown_to_speech_sentences(title: str, content: str) -> List[str]:
    text = content.strip()
    text = re.sub(
        r"```([a-zA-Z0-9_+-]*)\n[\s\S]*?```",
        lambda m: f"\nHere is a {m.group(1) or 'code'} snippet.\n",
        text,
    )
    text = re.sub(r"!\[([^\]]*)\]\([^)]+\)", lambda m: f"\nFigure: {m.group(1)}.\n" if m.group(1) else "\n", text)
    text = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", text)
    text = re.sub(r"https?://([^\s/]+)\S*", r"Reference link to \1.", text)
    text = re.sub(r"^#{1,6}\s+(.+)$", r"\nSection: \1.\n", text, flags=re.MULTILINE)
    text = re.sub(r"\$\$([\s\S]*?)\$\$", lambda m: f" {latex_to_spoken(m.group(1))}. ", text)
    text = re.sub(r"\$([^\$]+)\$", lambda m: f" {latex_to_spoken(m.group(1))} ", text)
    text = re.sub(r"[`*_>~]", "", text)
    text = re.sub(r"\s+", " ", text).strip()

    raw_sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", text) if s.strip()]
    sentences = [f"{title.strip()}."] + raw_sentences
    return [s for s in sentences if len(s) > 1]


@app.get("/")
def root():
    ready = "classifier" in models and "embedder" in models
    return {"service": "Axiom AI Service", "status": "ok" if ready else "loading"}


@app.get("/health")
def health():
    ready = "classifier" in models and "embedder" in models
    if not ready:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Models are still loading.",
        )
    return {"status": "ok", "models_loaded": True}


@app.post("/speech-script", response_model=SpeechResponse, dependencies=[Depends(verify_service_secret)])
def speech_script(req: SpeechRequest):
    return SpeechResponse(sentences=markdown_to_speech_sentences(req.title, req.content))


@lru_cache(maxsize=256)
def _embed_cached(text: str) -> tuple[float, ...]:
    embedder: SentenceTransformer = models["embedder"]
    vec = embedder.encode([text], normalize_embeddings=True)[0]
    return tuple(vec.tolist())


@app.post("/embed", response_model=EmbedResponse, dependencies=[Depends(verify_service_secret)])
def embed(req: EmbedRequest):
    if "embedder" not in models:
        raise HTTPException(status_code=503, detail="Embedder not ready.")
    return EmbedResponse(embedding=list(_embed_cached(req.text[:3000])))


@app.post("/analyze", response_model=AnalyzeResponse, dependencies=[Depends(verify_service_secret)])
def analyze(req: AnalyzeRequest):
    if "classifier" not in models or "embedder" not in models:
        raise HTTPException(status_code=503, detail="Models not ready.")

    classifier = models["classifier"]
    embedder: SentenceTransformer = models["embedder"]

    clean_body = strip_markdown(req.content)
    quality_error = check_quality(req.title, clean_body)

    chunks = chunk_text(clean_body, chunk_size=1200, overlap=200, max_chunks=8)
    title_emb = embedder.encode([req.title.strip()], normalize_embeddings=True)[0]
    chunk_embs = embedder.encode(chunks, normalize_embeddings=True)
    body_emb = np.mean(chunk_embs, axis=0)
    body_norm = np.linalg.norm(body_emb)
    if body_norm > 0:
        body_emb = body_emb / body_norm

    doc_emb = 0.25 * title_emb + 0.75 * body_emb
    doc_norm = np.linalg.norm(doc_emb)
    if doc_norm > 0:
        doc_emb = doc_emb / doc_norm
    embedding = doc_emb.tolist()

    if quality_error:
        return AnalyzeResponse(
            accepted=False,
            pillars=[],
            pillar_scores={},
            tags=[],
            tldr=[],
            embedding=embedding,
            reason=quality_error,
        )

    # 1. Batched NLI across chunks + Semantic Anchor Similarity
    chunk_inputs = [f"{req.title}. {chunk}" for chunk in chunks]
    batch_results = classifier(
        chunk_inputs,
        candidate_labels=CORE_PILLARS,
        hypothesis_template="This technical article is about {}.",
        multi_label=True,
    )
    if isinstance(batch_results, dict):
        batch_results = [batch_results]

    agg_scores: dict[str, list[float]] = {label: [] for label in CORE_PILLARS}
    for res in batch_results:
        for label, score in zip(res["labels"], res["scores"]):
            agg_scores[label].append(float(score))

    anchor_embs: dict[str, list[np.ndarray]] = models["anchor_embs"]
    pillar_scores: dict[str, float] = {}
    for label in CORE_PILLARS:
        vals = agg_scores[label]
        nli_score = 0.6 * max(vals) + 0.4 * (sum(vals) / len(vals))
        sem_sim = max(0.0, max(float(doc_emb @ anc) for anc in anchor_embs[label]))
        sem_score = min(1.0, max(0.0, (sem_sim - 0.14) / 0.32))
        pillar_scores[label] = round(0.35 * nli_score + 0.65 * sem_score, 4)

    detected_pillars = [
        PILLAR_MAP[label]
        for label in CORE_PILLARS
        if pillar_scores.get(label, 0.0) >= PILLAR_THRESHOLD
    ]

    if not detected_pillars:
        score_summary = ", ".join(
            f"{PILLAR_MAP[k]}: {pillar_scores.get(k, 0.0):.0%}" for k in CORE_PILLARS
        )
        return AnalyzeResponse(
            accepted=False,
            pillars=[],
            pillar_scores=pillar_scores,
            tags=[],
            tldr=[],
            embedding=embedding,
            reason=(
                f"This article doesn't appear closely related to Technology, Finance, or Math "
                f"({score_summary}). Please ensure your post covers one of these core topics."
            ),
        )

    # 2. Check title-body alignment & title relevance
    title_result = classifier(
        req.title.strip(),
        candidate_labels=CORE_PILLARS,
        hypothesis_template="This technical article is about {}.",
        multi_label=True,
    )
    max_title_score = max(float(s) for s in title_result["scores"])
    title_body_sim = float(title_emb @ body_emb)

    if title_body_sim < 0.18 and max_title_score < 0.40:
        return AnalyzeResponse(
            accepted=False,
            pillars=detected_pillars,
            pillar_scores=pillar_scores,
            tags=[],
            tldr=[],
            embedding=embedding,
            reason=(
                "The title does not appear aligned with the article body or its topic. "
                "Please write a descriptive title that matches your content."
            ),
        )

    # 3. Verify user-selected main tags against AI-detected pillars
    user_pillars = [p for p in (req.user_pillars or []) if p in {"Tech", "Finance", "Math"}]
    if user_pillars:
        mismatched = [p for p in user_pillars if p not in detected_pillars]
        if mismatched:
            return AnalyzeResponse(
                accepted=False,
                pillars=detected_pillars,
                pillar_scores=pillar_scores,
                tags=[],
                tldr=[],
                embedding=embedding,
                reason=(
                    f"Tag mismatch: You selected [{', '.join(mismatched)}], "
                    f"but the content matches [{', '.join(detected_pillars)}]. "
                    f"Please correct your topic tags to [{', '.join(detected_pillars)}] or leave them unselected for auto-tagging."
                ),
            )
        final_pillars = user_pillars
    else:
        final_pillars = detected_pillars

    # 4. Accurate sub-topic tagging using descriptive SUBTOPIC_ANCHORS + NLI verification
    subtopic_embs: np.ndarray = models["subtopic_embs"]
    subtopic_sims = subtopic_embs @ doc_emb
    top_cand_indices = np.argsort(subtopic_sims)[-5:][::-1]
    top_candidates = [SUBTOPICS[i] for i in top_cand_indices]

    tag_res = classifier(
        f"{req.title}. {chunks[0][:600]}",
        candidate_labels=top_candidates,
        hypothesis_template="This technical article is about {}.",
        multi_label=True,
    )
    combined_tags = []
    for label, nli_s in zip(tag_res["labels"], tag_res["scores"]):
        idx = SUBTOPICS.index(label)
        sem_s = min(1.0, max(0.0, (float(subtopic_sims[idx]) - 0.12) / 0.35))
        score = 0.35 * float(nli_s) + 0.65 * sem_s
        combined_tags.append((label, score))
    combined_tags.sort(key=lambda x: x[1], reverse=True)
    tags = [label for label, score in combined_tags if score >= 0.35][:4]
    if not tags:
        tags = [combined_tags[0][0]]

    # 5. Clean extractive TL;DR
    tldr = extract_tldr(req.content, embedder, doc_emb, max_bullets=3)

    return AnalyzeResponse(
        accepted=True,
        pillars=final_pillars,
        pillar_scores=pillar_scores,
        tags=tags,
        tldr=tldr,
        embedding=embedding,
        reason=None,
    )
