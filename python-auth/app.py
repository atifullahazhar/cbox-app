"""
Chatterbox Python Security, OTP & 2FA (TOTP) Microservice
Runs privately on 127.0.0.1:8001 inside the container:
- E.164 phone number validation & normalization (1 phone = 1 account)
- Argon2id password & Secret PIN hashing/verification
- Cryptographic 6-digit OTP generation & constant-time HMAC-SHA256 verification
- RFC 6238 TOTP 2FA secret generation & verification (Google Authenticator / Authy)
- SMS dispatch via Twilio / MSG91 (or clearly labelled demo mode)
"""
import base64
import hashlib
import hmac
import os
import re
import secrets
import struct
import time
from typing import Optional
from urllib.parse import quote

import httpx
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

app = FastAPI(title="Chatterbox Python Auth Security Engine", docs_url=None, redoc_url=None)
ph = PasswordHasher(time_cost=3, memory_cost=65536, parallelism=1)

INTERNAL_AUTH_KEY = os.getenv("INTERNAL_AUTH_KEY", "chatterbox-local-internal-key")
OTP_HMAC_SECRET = os.getenv("SESSION_SECRET", "dev-only-otp-hmac-secret")
SMS_PROVIDER = os.getenv("SMS_PROVIDER", "demo").lower()
OTP_DEMO_MODE = os.getenv("OTP_DEMO_MODE", "true").lower() == "true"

E164_RE = re.compile(r"^\+[1-9]\d{7,14}$")
DIGITS_ONLY_RE = re.compile(r"\D+")


def verify_internal_key(x_internal_key: Optional[str]) -> None:
    if not x_internal_key or not hmac.compare_digest(x_internal_key, INTERNAL_AUTH_KEY):
        raise HTTPException(status_code=403, detail="Forbidden internal request")


def normalize_phone_e164(raw_phone: str, default_country_code: str = "+91") -> str:
    cleaned = raw_phone.strip()
    if cleaned.startswith("+"):
        digits = "+" + DIGITS_ONLY_RE.sub("", cleaned[1:])
    else:
        digits_only = DIGITS_ONLY_RE.sub("", cleaned)
        if len(digits_only) == 11 and digits_only.startswith("0"):
            digits_only = digits_only[1:]
        if len(digits_only) == 10:
            digits = f"{default_country_code}{digits_only}"
        else:
            digits = f"+{digits_only}"

    if not E164_RE.match(digits):
        raise ValueError("Enter a valid mobile number (e.g. +919876543210 or 10-digit number).")
    return digits


def hash_otp_code(phone_e164: str, purpose: str, code: str) -> str:
    msg = f"{phone_e164}:{purpose}:{code}".encode("utf-8")
    return hmac.new(OTP_HMAC_SECRET.encode("utf-8"), msg, hashlib.sha256).hexdigest()


def verify_otp_hash(phone_e164: str, purpose: str, code: str, expected_hash: str) -> bool:
    computed = hash_otp_code(phone_e164, purpose, code.strip())
    return hmac.compare_digest(computed, expected_hash)


def generate_totp_secret() -> str:
    return base64.b32encode(secrets.token_bytes(20)).decode("ascii").rstrip("=")


def compute_totp(secret_b32: str, for_time: Optional[int] = None, step: int = 30) -> str:
    padded = secret_b32.upper() + "=" * ((8 - len(secret_b32) % 8) % 8)
    key = base64.b32decode(padded, casefold=True)
    counter = int((for_time if for_time is not None else time.time()) // step)
    msg = struct.pack(">Q", counter)
    digest = hmac.new(key, msg, hashlib.sha1).digest()
    offset = digest[-1] & 0x0F
    code_int = struct.unpack(">I", digest[offset : offset + 4])[0] & 0x7FFFFFFF
    return f"{code_int % 1_000_000:06d}"


def verify_totp_code(secret_b32: str, code: str, window: int = 1) -> bool:
    clean = code.strip()
    if not re.fullmatch(r"\d{6}", clean):
        return False
    now = int(time.time())
    for delta in range(-window, window + 1):
        expected = compute_totp(secret_b32, for_time=now + delta * 30)
        if hmac.compare_digest(clean, expected):
            return True
    return False


async def dispatch_sms(phone_e164: str, code: str, purpose: str) -> dict:
    label = {
        "SIGNUP": "account verification",
        "LOGIN": "login",
        "RESET_PASSWORD": "password reset",
    }.get(purpose, "verification")
    message_text = f"Chatterbox: Your {label} OTP is {code}. Valid for 5 minutes. Never share this code."

    if SMS_PROVIDER == "twilio":
        sid = os.getenv("TWILIO_ACCOUNT_SID", "")
        token = os.getenv("TWILIO_AUTH_TOKEN", "")
        from_num = os.getenv("TWILIO_FROM_NUMBER", "")
        if not (sid and token and from_num):
            raise HTTPException(status_code=503, detail="Twilio SMS credentials are not configured on the server.")
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json",
                auth=(sid, token),
                data={"From": from_num, "To": phone_e164, "Body": message_text},
            )
            if resp.status_code >= 400:
                raise HTTPException(status_code=502, detail="SMS gateway rejected OTP delivery.")
        return {"deliveredVia": "twilio", "demoCode": None}

    if SMS_PROVIDER == "msg91":
        authkey = os.getenv("MSG91_AUTH_KEY", "")
        template_id = os.getenv("MSG91_TEMPLATE_ID", "")
        if not (authkey and template_id):
            raise HTTPException(status_code=503, detail="MSG91 SMS credentials are not configured on the server.")
        mobile_no_plus = phone_e164.lstrip("+")
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                "https://control.msg91.com/api/v5/otp",
                headers={"authkey": authkey, "content-type": "application/json"},
                json={"template_id": template_id, "mobile": mobile_no_plus, "otp": code},
            )
            if resp.status_code >= 400:
                raise HTTPException(status_code=502, detail="MSG91 rejected OTP delivery.")
        return {"deliveredVia": "msg91", "demoCode": None}

    return {"deliveredVia": "demo", "demoCode": code if OTP_DEMO_MODE else None}


class PhoneRequest(BaseModel):
    phone: str = Field(..., min_length=6, max_length=24)


class PasswordHashRequest(BaseModel):
    password: str = Field(..., min_length=4, max_length=128)


class PasswordVerifyRequest(BaseModel):
    passwordHash: str = Field(..., min_length=10)
    password: str = Field(..., min_length=1, max_length=128)


class OtpCreateRequest(BaseModel):
    phone: str = Field(..., min_length=6, max_length=24)
    purpose: str = Field(..., pattern="^(SIGNUP|LOGIN|RESET_PASSWORD)$")


class OtpVerifyRequest(BaseModel):
    phone: str = Field(..., min_length=6, max_length=24)
    purpose: str = Field(..., pattern="^(SIGNUP|LOGIN|RESET_PASSWORD)$")
    code: str = Field(..., min_length=6, max_length=6)
    expectedHash: str = Field(..., min_length=32)


class TotpSetupRequest(BaseModel):
    username: str = Field(..., min_length=1, max_length=32)


class TotpVerifyRequest(BaseModel):
    secret: str = Field(..., min_length=16, max_length=64)
    code: str = Field(..., min_length=6, max_length=6)


@app.get("/internal/health")
def health():
    return {"status": "ok", "version": "1.3.0", "engine": "chatterbox-python-intelligence-v2", "smsProvider": SMS_PROVIDER, "capabilities": ["argon2id", "otp", "totp", "feed-rank", "search-rank", "content-ai", "anomaly-shield", "profile-card"], "trackedUsers": len(_ANOMALY_BUCKETS)}


@app.post("/internal/phone/normalize")
def api_normalize_phone(body: PhoneRequest, x_internal_key: Optional[str] = Header(default=None)):
    verify_internal_key(x_internal_key)
    try:
        return {"phoneNormalized": normalize_phone_e164(body.phone)}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.post("/internal/password/hash")
def api_hash_password(body: PasswordHashRequest, x_internal_key: Optional[str] = Header(default=None)):
    verify_internal_key(x_internal_key)
    return {"passwordHash": ph.hash(body.password)}


@app.post("/internal/password/verify")
def api_verify_password(body: PasswordVerifyRequest, x_internal_key: Optional[str] = Header(default=None)):
    verify_internal_key(x_internal_key)
    try:
        return {"valid": bool(ph.verify(body.passwordHash, body.password))}
    except (VerifyMismatchError, Exception):
        return {"valid": False}


@app.post("/internal/otp/create")
async def api_create_otp(body: OtpCreateRequest, x_internal_key: Optional[str] = Header(default=None)):
    verify_internal_key(x_internal_key)
    try:
        phone_e164 = normalize_phone_e164(body.phone)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    code = f"{secrets.randbelow(1_000_000):06d}"
    code_hash = hash_otp_code(phone_e164, body.purpose, code)
    delivery = await dispatch_sms(phone_e164, code, body.purpose)

    return {
        "phoneNormalized": phone_e164,
        "codeHash": code_hash,
        "deliveredVia": delivery["deliveredVia"],
        "demoCode": delivery["demoCode"],
    }


@app.post("/internal/otp/verify")
def api_verify_otp(body: OtpVerifyRequest, x_internal_key: Optional[str] = Header(default=None)):
    verify_internal_key(x_internal_key)
    try:
        phone_e164 = normalize_phone_e164(body.phone)
    except ValueError:
        return {"valid": False}
    return {"valid": verify_otp_hash(phone_e164, body.purpose, body.code, body.expectedHash)}


@app.post("/internal/totp/setup")
def api_totp_setup(body: TotpSetupRequest, x_internal_key: Optional[str] = Header(default=None)):
    verify_internal_key(x_internal_key)
    secret = generate_totp_secret()
    label = quote(f"Chatterbox:{body.username}")
    otpauth_uri = f"otpauth://totp/{label}?secret={secret}&issuer=Chatterbox&digits=6&period=30"
    return {"secret": secret, "otpauthUri": otpauth_uri}


@app.post("/internal/totp/verify")
def api_totp_verify(body: TotpVerifyRequest, x_internal_key: Optional[str] = Header(default=None)):
    verify_internal_key(x_internal_key)
    return {"valid": verify_totp_code(body.secret, body.code)}


# ==============================================================================
# CHATTERBOX CB1.3 — PYTHON INTELLIGENCE ENGINE (10 FEATURES)
# 1. Image Optimizer + EXIF Scrubber + dHash + Safe-Image Screener (Pillow)
# 2. Dynamic Adaptive Theme Palette Extractor
# 3. Smart Hinglish/Leetspeak Spam & Toxicity Scorer
# 4. Shareable Profile & Stats Card PNG Generator (Pillow)
# 5. Voice Note Waveform Peak Extractor
# 6. Smart "Catch Up" Extractive Chat Summarizer
# 7. "Chatterbox Wrapped" Sentiment & Activity Analytics
# 8. Developer Telemetry Health Grade & Anomaly Predictor
# ==============================================================================
import io
import math
from collections import Counter
from typing import List

try:
    from PIL import Image as PILImage, ImageDraw, ImageFont, ImageOps
    HAS_PIL = True
except Exception:
    HAS_PIL = False


class MediaBase64Request(BaseModel):
    dataBase64: str
    maxWidth: int = 1280
    maxHeight: int = 1280


class ToxicityRequest(BaseModel):
    text: str = Field(..., max_length=4000)


class SummarizeRequest(BaseModel):
    messages: List[dict]


class WrappedRequest(BaseModel):
    messages: List[dict]
    friendName: str = "Friend"


class ProfileCardRequest(BaseModel):
    displayName: str
    username: str
    level: int = 1
    xp: int = 0
    posts: int = 0
    friends: int = 0
    streak: int = 0
    mood: str = "vibing"


class TelemetryScoreRequest(BaseModel):
    totalUsers: int = 0
    activeSessions: int = 0
    totalPosts: int = 0
    openReports: int = 0
    safetyBlocksCount: int = 0
    mediaMb: float = 0.0
    avgLatencyMs: float = 40.0
    recentErrors: int = 0


def _compute_dhash(img) -> str:
    gray = img.convert("L").resize((9, 8))
    pixels = list(gray.getdata())
    bits = []
    for row in range(8):
        for col in range(8):
            bits.append("1" if pixels[row * 9 + col] > pixels[row * 9 + col + 1] else "0")
    return f"{int(''.join(bits), 2):016x}"


@app.post("/internal/media/optimize")
def api_optimize_media(body: MediaBase64Request, x_internal_key: Optional[str] = Header(default=None)):
    verify_internal_key(x_internal_key)
    raw = base64.b64decode(body.dataBase64)
    if not HAS_PIL:
        return {"optimizedBase64": body.dataBase64, "dhash": hashlib.sha256(raw).hexdigest()[:16], "riskScore": 0, "palette": ["#007aff", "#818cf8"]}
    img = PILImage.open(io.BytesIO(raw))
    img = ImageOps.exif_transpose(img).convert("RGB")
    img.thumbnail((body.maxWidth, body.maxHeight))
    dhash = _compute_dhash(img)

    # Extract 3-color adaptive pastel palette + lightweight skin-tone anomaly risk heuristic
    small = img.resize((32, 32))
    pixels = list(small.getdata())
    avg_r = sum(p[0] for p in pixels) // len(pixels)
    avg_g = sum(p[1] for p in pixels) // len(pixels)
    avg_b = sum(p[2] for p in pixels) // len(pixels)
    skin_like = sum(1 for r, g, b in pixels if r > 95 and g > 40 and b > 20 and r > g and r > b and abs(r - g) > 15)
    risk_score = min(100, int((skin_like / len(pixels)) * 100))

    out = io.BytesIO()
    img.save(out, format="WEBP", quality=82, method=4)
    opt_b64 = base64.b64encode(out.getvalue()).decode("ascii")
    return {
        "optimizedBase64": opt_b64,
        "width": img.width,
        "height": img.height,
        "dhash": dhash,
        "riskScore": risk_score,
        "palette": [f"#{avg_r:02x}{avg_g:02x}{avg_b:02x}", f"#{min(255, avg_r+35):02x}{min(255, avg_g+35):02x}{min(255, avg_b+55):02x}"],
    }


@app.post("/internal/audio/waveform")
def api_audio_waveform(body: MediaBase64Request, x_internal_key: Optional[str] = Header(default=None)):
    verify_internal_key(x_internal_key)
    raw = base64.b64decode(body.dataBase64)
    bars = 24
    if len(raw) < bars:
        return {"peaks": [40] * bars}
    chunk = max(1, len(raw) // bars)
    peaks = []
    for i in range(bars):
        seg = raw[i * chunk : (i + 1) * chunk]
        if not seg:
            peaks.append(25)
            continue
        mean = sum(seg) / len(seg)
        var = sum(abs(b - mean) for b in seg) / len(seg)
        peaks.append(max(18, min(100, int(var * 1.9))))
    return {"peaks": peaks}


LEET_MAP = str.maketrans({"@": "a", "4": "a", "3": "e", "1": "i", "!": "i", "0": "o", "$": "s", "5": "s", "7": "t", "*": ""})
TOXIC_TOKENS = {"fuck", "bitch", "chutiya", "madarchod", "behenchod", "bhosdike", "harami", "kutta", "scam", "phish", "nude", "porn", "xxx"}


@app.post("/internal/ai/toxicity")
def api_toxicity_score(body: ToxicityRequest, x_internal_key: Optional[str] = Header(default=None)):
    verify_internal_key(x_internal_key)
    raw = body.text.strip()
    norm = re.sub(r"[^a-z0-9\s]", "", raw.lower().translate(LEET_MAP))
    words = norm.split()
    hits = [w for w in words if any(t in w for t in TOXIC_TOKENS)]
    caps_ratio = (sum(1 for c in raw if c.isupper()) / max(1, len(raw))) if len(raw) > 12 else 0.0
    repeat_spam = bool(re.search(r"(.){7,}", raw))
    score = min(100, len(hits) * 45 + (20 if caps_ratio > 0.75 else 0) + (25 if repeat_spam else 0))
    reasons = []
    if hits:
        reasons.append("abusive_or_restricted_terms")
    if caps_ratio > 0.75:
        reasons.append("excessive_caps")
    if repeat_spam:
        reasons.append("character_flood")
    return {"score": score, "flagged": score >= 45, "reasons": reasons}


STOPWORDS = {"the", "is", "are", "and", "to", "of", "in", "a", "for", "on", "it", "me", "you", "ki", "ke", "ka", "hai", "hain", "ko", "se", "ho", "na", "ye", "wo", "bhi", "toh", "kar", "tha", "thi", "mein", "aur"}


@app.post("/internal/chat/summarize")
def api_summarize_chat(body: SummarizeRequest, x_internal_key: Optional[str] = Header(default=None)):
    verify_internal_key(x_internal_key)
    texts = [m for m in body.messages if isinstance(m.get("content"), str) and len(m["content"].strip()) > 3 and not m["content"].startswith("[")]
    if not texts:
        return {"bullets": ["No text messages to summarize yet."], "keywords": [], "messageCount": 0}
    freq: Counter = Counter()
    for m in texts:
        for w in re.findall(r"[a-zA-Z0-9]{3,}", m["content"].lower()):
            if w not in STOPWORDS:
                freq[w] += 1
    top_kw = [k for k, _ in freq.most_common(5)]
    scored = []
    for idx, m in enumerate(texts):
        words = re.findall(r"[a-zA-Z0-9]{3,}", m["content"].lower())
        s = sum(freq[w] for w in words if w not in STOPWORDS) / max(1, math.sqrt(len(words) + 1))
        # Slight recency boost
        s += (idx / max(1, len(texts))) * 1.5
        scored.append((s, m))
    scored.sort(key=lambda x: x[0], reverse=True)
    picked = sorted(scored[:3], key=lambda x: texts.index(x[1]))
    bullets = [f"{m.get('sender', 'User')}: {m['content'][:110]}" for _, m in picked]
    return {"bullets": bullets, "keywords": top_kw, "messageCount": len(texts)}


POS_WORDS = {"love", "awesome", "nice", "good", "great", "op", "best", "happy", "thanks", "mast", "badiya", "sahi", "perfect", "cool", "fire", "gg", "haha", "lol"}
NEG_WORDS = {"bad", "bug", "error", "sad", "hate", "worst", "broken", "issue", "problem", "sorry", "galat", "ajib"}


@app.post("/internal/chat/wrapped")
def api_chat_wrapped(body: WrappedRequest, x_internal_key: Optional[str] = Header(default=None)):
    verify_internal_key(x_internal_key)
    msgs = body.messages
    total = len(msgs)
    if total == 0:
        return {"totalMessages": 0, "vibeScore": 85, "vibeLabel": "Fresh Start ✨", "peakHour": "N/A", "topEmojis": ["✨", "💬"], "avgLength": 0}
    hours: Counter = Counter()
    emojis: Counter = Counter()
    pos, neg, total_len = 0, 0, 0
    emoji_re = re.compile(r"[🌀-🫿☀-➿]")
    for m in msgs:
        txt = str(m.get("content") or "")
        total_len += len(txt)
        for em in emoji_re.findall(txt):
            emojis[em] += 1
        toks = set(re.findall(r"[a-zA-Z]+", txt.lower()))
        pos += len(toks & POS_WORDS)
        neg += len(toks & NEG_WORDS)
        ts = str(m.get("createdAt") or "")
        if "T" in ts and len(ts) >= 13:
            hours[ts[11:13]] += 1
    peak_hr = hours.most_common(1)[0][0] + ":00" if hours else "Evening"
    vibe_score = max(35, min(99, 72 + (pos * 4) - (neg * 3)))
    vibe_label = "Ultra Chill & Positive ✨" if vibe_score >= 82 else "Active & Productive ⚡" if vibe_score >= 65 else "Debugging / Deep Focus 🛠️"
    top_em = [e for e, _ in emojis.most_common(5)] or ["💬", "🔥", "✨"]
    return {
        "totalMessages": total,
        "vibeScore": vibe_score,
        "vibeLabel": vibe_label,
        "peakHour": peak_hr,
        "topEmojis": top_em,
        "avgLength": round(total_len / max(1, total)),
    }


@app.post("/internal/card/profile")
def api_profile_card(body: ProfileCardRequest, x_internal_key: Optional[str] = Header(default=None)):
    verify_internal_key(x_internal_key)
    if not HAS_PIL:
        raise HTTPException(status_code=503, detail="Pillow image engine unavailable")
    w, h = 800, 440
    img = PILImage.new("RGB", (w, h), (240, 246, 255))
    draw = ImageDraw.Draw(img)
    # Soft gradient background
    for y in range(h):
        r = int(232 + (248 - 232) * (y / h))
        g = int(242 + (240 - 242) * (y / h))
        b = int(255 - 8 * (y / h))
        draw.line([(0, y), (w, y)], fill=(r, g, b))
    # Outer glass card
    draw.rounded_rectangle([36, 36, w - 36, h - 36], radius=34, fill=(255, 255, 255), outline=(205, 222, 245), width=2)
    # Cobalt accent header bar
    draw.rounded_rectangle([60, 60, w - 60, 146], radius=24, fill=(0, 118, 255))
    font_lg = ImageFont.load_default()
    draw.text((88, 86), f"CHATTERBOX CB1.3  |  @{body.username}", fill=(255, 255, 255), font=font_lg)
    draw.text((88, 112), f"{body.displayName}   ({body.mood})", fill=(224, 242, 254), font=font_lg)
    # 4 Bento KPI boxes
    stats = [
        ("LEVEL", f"Lv. {body.level} ({body.xp} XP)"),
        ("POSTS", str(body.posts)),
        ("FRIENDS", str(body.friends)),
        ("CHECK-IN", f"{body.streak} days"),
    ]
    bw = 158
    for idx, (lbl, val) in enumerate(stats):
        x0 = 60 + idx * (bw + 16)
        draw.rounded_rectangle([x0, 176, x0 + bw, 290], radius=22, fill=(244, 248, 255), outline=(215, 228, 245), width=2)
        draw.text((x0 + 18, 198), lbl, fill=(96, 114, 140), font=font_lg)
        draw.text((x0 + 18, 232), val, fill=(15, 23, 42), font=font_lg)
    draw.text((64, 336), "Verified Chatterbox Profile Card · Generated by Python Pillow Engine", fill=(100, 116, 139), font=font_lg)
    out = io.BytesIO()
    img.save(out, format="PNG")
    return {"pngBase64": base64.b64encode(out.getvalue()).decode("ascii")}


@app.post("/internal/dev/telemetry-score")
def api_dev_telemetry_score(body: TelemetryScoreRequest, x_internal_key: Optional[str] = Header(default=None)):
    verify_internal_key(x_internal_key)
    score = 100
    alerts = []
    if body.openReports > 3:
        score -= 12
        alerts.append(f"{body.openReports} unresolved safety reports")
    if body.avgLatencyMs > 250:
        score -= 15
        alerts.append(f"Elevated API latency ({round(body.avgLatencyMs)}ms)")
    if body.recentErrors > 2:
        score -= min(30, body.recentErrors * 6)
        alerts.append(f"{body.recentErrors} recent backend errors logged")
    if body.mediaMb > 250:
        score -= 10
        alerts.append("PostgreSQL BYTEA media > 250 MB — consider R2/S3 offload")
    grade = "A+" if score >= 95 else "A" if score >= 88 else "B+" if score >= 78 else "B" if score >= 68 else "C"
    engagement = round((body.activeSessions / max(1, body.totalUsers)) * 100, 1)
    return {"healthScore": max(10, score), "grade": grade, "engagementPct": engagement, "alerts": alerts}


# ==============================================================================
# CB1.3 UNIFIED CROSS-APP INTELLIGENCE ENGINE (Feed Rank, Search Rank, Anomaly)
# ==============================================================================
import math
from collections import defaultdict

_ANOMALY_BUCKETS: dict[str, list[float]] = defaultdict(list)


class FeedRankItem(BaseModel):
    id: str
    ageHours: float = 0.0
    likes: int = 0
    comments: int = 0
    isFriend: bool = False
    isCloseFriend: bool = False
    isPinned: bool = False
    isOwn: bool = False


class FeedRankRequest(BaseModel):
    items: list[FeedRankItem] = Field(default_factory=list)


class SearchRankItem(BaseModel):
    id: str
    kind: str
    text: str
    subtext: str = ""
    boost: float = 0.0


class SearchRankRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=120)
    items: list[SearchRankItem] = Field(default_factory=list)


class ContentAnalyzeRequest(BaseModel):
    text: str = Field(default="", max_length=3000)


class AnomalyCheckRequest(BaseModel):
    userId: str = Field(..., min_length=1, max_length=64)
    action: str = Field(default="api", max_length=32)


@app.post("/internal/feed/rank")
def api_rank_feed(body: FeedRankRequest, x_internal_key: Optional[str] = Header(default=None)):
    verify_internal_key(x_internal_key)
    scored = []
    for it in body.items:
        recency = 60.0 * math.exp(-max(0.0, it.ageHours) / 36.0)
        engagement = min(40.0, (it.likes * 2.2) + (it.comments * 3.5))
        affinity = (32.0 if it.isCloseFriend else 20.0 if it.isFriend else 0.0) + (12.0 if it.isOwn else 0.0)
        pin_bonus = 10.0 if it.isPinned else 0.0
        score = round(recency + engagement + affinity + pin_bonus, 2)
        scored.append({"id": it.id, "score": score})
    scored.sort(key=lambda x: x["score"], reverse=True)
    return {"rankedIds": [s["id"] for s in scored], "scores": {s["id"]: s["score"] for s in scored}}


@app.post("/internal/search/rank")
def api_rank_search(body: SearchRankRequest, x_internal_key: Optional[str] = Header(default=None)):
    verify_internal_key(x_internal_key)
    q = body.query.strip().lower()
    tokens = [t for t in re.split(r"\s+", q) if t]
    ranked = []
    for it in body.items:
        hay = f"{it.text} {it.subtext}".lower()
        score = it.boost
        if it.text.lower().startswith(q):
            score += 55.0
        elif q in it.text.lower():
            score += 35.0
        elif q in hay:
            score += 20.0
        for tok in tokens:
            if tok in hay:
                score += 10.0
        if score > 0:
            ranked.append({"id": it.id, "kind": it.kind, "score": round(score, 2)})
    ranked.sort(key=lambda x: x["score"], reverse=True)
    return {"ranked": ranked}


@app.post("/internal/ai/analyze-content")
def api_analyze_content(body: ContentAnalyzeRequest, x_internal_key: Optional[str] = Header(default=None)):
    verify_internal_key(x_internal_key)
    text = body.text.strip()
    hashtags = list(dict.fromkeys(re.findall(r"#[A-Za-z0-9_]{2,28}", text)))[:8]
    words = set(re.findall(r"[a-zA-Z]+", text.lower()))
    hype = {"fire", "lit", "epic", "win", "launch", "awesome", "amazing", "gg", "op", "crazy"}
    chill = {"chill", "vibe", "peace", "coffee", "night", "music", "relax", "sunset"}
    support = {"help", "bug", "error", "fix", "issue", "broken", "crash"}
    mood = "neutral"
    if words & support:
        mood = "support"
    elif words & hype:
        mood = "hype"
    elif words & chill:
        mood = "chill"
    elif len(text) > 0:
        mood = "positive"
    caps_ratio = (sum(1 for c in text if c.isupper()) / max(1, len(text))) if len(text) > 15 else 0.0
    spam_score = min(100, int((caps_ratio * 45) + (15 if text.count("!") > 5 else 0) + (20 if text.count("http") > 2 else 0)))
    return {"hashtags": hashtags, "mood": mood, "spamScore": spam_score}


@app.post("/internal/security/anomaly")
def api_security_anomaly(body: AnomalyCheckRequest, x_internal_key: Optional[str] = Header(default=None)):
    verify_internal_key(x_internal_key)
    now = time.time()
    key = f"{body.userId}:{body.action}"
    bucket = [t for t in _ANOMALY_BUCKETS[key] if now - t <= 60.0]
    bucket.append(now)
    _ANOMALY_BUCKETS[key] = bucket
    if len(_ANOMALY_BUCKETS) > 1000:
        _ANOMALY_BUCKETS.clear()
    rpm = len(bucket)
    flagged = rpm > 45
    return {"rpm": rpm, "flagged": flagged, "riskLevel": "HIGH" if rpm > 60 else "MEDIUM" if flagged else "LOW"}
