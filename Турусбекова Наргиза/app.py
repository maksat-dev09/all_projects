"""Дашборд Streamlit: волны мозга в реальном времени, распознанный текст, озвучка.

Запуск:   streamlit run app.py

Конвейер работает в фоновом потоке и не зависит от перерисовок страницы;
блок live_view() раз в 0.3 с забирает снимок состояния и перерисовывает графики.
Озвучка идёт на ТОМ компьютере, где запущен Streamlit (не в браузере).
"""
from __future__ import annotations

import numpy as np
import plotly.graph_objects as go
import streamlit as st

from bci.acquisition.filters import welch_psd
from bci.builder import build_pipeline
from bci.config import BCIConfig
from bci.decoder.factory import torch_available
from bci.vocabulary import VOCAB, WORDS

CFG = BCIConfig()
PRESETS = {
    "Я хочу пить": ["я", "хочу", "пить"],
    "Привет, я хочу есть": ["привет", "я", "хочу", "есть"],
    "У меня болит голова": ["болит", "голова"],
    "Позовите врача, пожалуйста": ["позови", "врач", "пожалуйста"],
    "Мне холодно": ["я", "холодно"],
    "Включите свет, пожалуйста": ["свет", "пожалуйста"],
    "Спасибо, я хочу домой": ["спасибо", "я", "хочу", "домой"],
}

st.set_page_config(page_title="BCI → Речь", page_icon="🧠", layout="wide")
st.title("🧠 BCI → Речь: прототип нейрокомпьютерного интерфейса")
st.caption("⚠️ Демонстрация на СИНТЕТИЧЕСКИХ сигналах: проверяется программная цепочка "
           "«сигнал → фильтры → нейросеть → коррекция → озвучка», а не чтение реальных мыслей. "
           "Не является медицинским изделием.")


# ----------------------------------------------------------------- боковая панель
with st.sidebar:
    st.header("⚙️ Настройки")
    st.subheader("Требуют перезапуска конвейера")
    source_label = st.radio("Источник сигнала", ["Симулятор", "LSL (реальный поток)"])
    decoder_kind = st.selectbox("Декодер", ["auto", "lite", "torch"],
                                help="auto: нейросеть PyTorch, если есть чекпойнт, иначе LDA (NumPy)")
    llm_kind = st.selectbox("Коррекция контекста", ["rules", "auto", "ollama", "anthropic"],
                            help="rules — офлайн-правила; ollama — локальная LLM; "
                                 "anthropic — облачный Claude (нужен ANTHROPIC_API_KEY)")
    tts_kind = st.selectbox("Движок озвучки", ["auto", "pyttsx3", "silero", "edge", "none"])
    restart = st.button("🔄 Перезапустить конвейер")

    st.subheader("Меняются на лету")
    auto_speak = st.checkbox("Озвучивать фразы автоматически", value=True)
    snr = st.slider("Сила нейронного сигнала (SNR)", 0.3, 1.5, 1.0, 0.05,
                    help="Ниже ≈0.7 декодер начинает ошибаться — так проверяют устойчивость")
    mains_on = st.checkbox("Сетевая наводка 50 Гц в сигнале", value=True)
    use_bp = st.checkbox("Полосовой фильтр 1–40 Гц", value=True)
    use_notch = st.checkbox("Режекторный фильтр 50 Гц", value=True)
    st.caption(f"PyTorch: {'установлен ✅' if torch_available() else 'не установлен (работает LDA)'}")


# -------------------------------------------------------------- жизненный цикл
def start_pipeline(key: tuple):
    src, dec, llm, tts = key
    with st.spinner("Запуск конвейера (первый запуск Silero/LDA может занять время)..."):
        pipe = build_pipeline(
            CFG, source="lsl" if src.startswith("LSL") else "sim",
            decoder=dec, llm=llm, tts=tts, realtime=True, log=lambda m: None)
    pipe.start()
    return pipe


key = (source_label, decoder_kind, llm_kind, tts_kind)
if restart or st.session_state.get("key") != key or "pipe" not in st.session_state:
    old = st.session_state.pop("pipe", None)
    if old is not None:
        old.close()
    try:
        st.session_state.pipe = start_pipeline(key)
        st.session_state.key = key
    except Exception as e:  # noqa: BLE001 — показываем причину вместо падения страницы
        st.error(f"Не удалось запустить конвейер: {e}")
        st.stop()

pipe = st.session_state.pipe
is_sim = pipe.source.is_simulated

# Применяем «живые» настройки (фильтр трогаем только при изменении — у него сбрасывается состояние).
pipe.auto_speak = auto_speak
if (pipe.filter.use_bandpass, pipe.filter.use_notch) != (use_bp, use_notch):
    pipe.filter.configure(bandpass=use_bp, notch=use_notch)
if is_sim:
    pipe.source.snr_scale = snr
    pipe.source.mains_on = mains_on

with st.sidebar:
    st.caption(f"Декодер: **{pipe.decoder.description}**  \nTTS: **{pipe.tts.name}**"
               + (f" ⚠️ {pipe.tts.error}" if pipe.tts.error else ""))


# -------------------------------------------------- управление «мысленной» фразой
st.subheader("🎛 Управление демонстрацией")
c1, c2 = st.columns(2)
with c1:
    preset = st.selectbox("Готовая фраза", list(PRESETS), disabled=not is_sim)
    if st.button("▶ «Подумать» эту фразу", disabled=not is_sim):
        pipe.say_phrase(PRESETS[preset])
with c2:
    chosen = st.multiselect("…или соберите свою из слов словаря", WORDS, disabled=not is_sim)
    if st.button("▶ «Подумать» выбранные слова", disabled=not is_sim or not chosen):
        pipe.say_phrase(chosen)
if not is_sim:
    st.info("Источник — реальный LSL-поток: сигнал приходит от устройства, запускать фразы не нужно.")


# ---------------------------------------------------------------------- графики
def eeg_figure(sig: np.ndarray, fs: int, title: str) -> go.Figure:
    fig = go.Figure()
    n_ch, n = sig.shape
    if n < 10:
        return fig
    sig = sig - sig.mean(axis=1, keepdims=True)
    offset = 6.0 * (sig.std() + 1e-9)
    step = max(1, n // 700)                           # прореживание ради скорости отрисовки
    t = np.arange(-n, 0)[::step] / fs
    for ch in range(n_ch):
        fig.add_trace(go.Scatter(x=t, y=sig[ch, ::step] + ch * offset, mode="lines",
                                 line=dict(width=1), showlegend=False, hoverinfo="skip"))
    fig.update_layout(
        title=title, height=520, margin=dict(l=50, r=10, t=40, b=40),
        xaxis_title="время, с", yaxis=dict(tickmode="array", showgrid=False,
                                           tickvals=[i * offset for i in range(n_ch)],
                                           ticktext=[f"Ch{i + 1}" for i in range(n_ch)]))
    return fig


def spectrum_figure(raw: np.ndarray, filt: np.ndarray, fs: int) -> go.Figure:
    fig = go.Figure()
    if raw.shape[1] < 64:
        return fig
    f, p_raw = welch_psd(raw[0] - raw[0].mean(), fs)
    _, p_flt = welch_psd(filt[0] - filt[0].mean(), fs)
    fig.add_trace(go.Scatter(x=f, y=p_raw, name="до фильтра", mode="lines"))
    fig.add_trace(go.Scatter(x=f, y=p_flt, name="после фильтра", mode="lines"))
    fig.add_vline(x=CFG.notch_hz, line_dash="dot", annotation_text=f"{CFG.notch_hz:.0f} Гц")
    fig.update_layout(height=520, margin=dict(l=50, r=10, t=40, b=40), title="Спектр канала Ch1",
                      xaxis_title="частота, Гц", yaxis_title="мощность", yaxis_type="log")
    return fig


def probs_figure(probs: np.ndarray) -> go.Figure:
    top = np.argsort(probs)[::-1][:6][::-1]
    fig = go.Figure(go.Bar(x=probs[top], y=[VOCAB[i] for i in top], orientation="h"))
    fig.update_layout(height=250, margin=dict(l=10, r=10, t=10, b=10), xaxis=dict(range=[0, 1]))
    return fig


@st.fragment(run_every=0.3)
def live_view() -> None:
    p = st.session_state.pipe
    s = p.state.snapshot(5.0)
    if s["error"]:
        st.error(f"Ошибка конвейера: {s['error']} — нажмите «Перезапустить конвейер».")

    m = st.columns(4)
    m[0].metric("Время потока", f"{s['t']:.1f} с")
    m[1].metric("Декодер, мс на окно", f"{s['decode_ms']:.1f}")
    m[2].metric("Коррекция текста, мс", "—" if s["llm_ms"] is None else f"{s['llm_ms']:.0f}")
    lat = p.tts.last_latency_ms
    m[3].metric("Озвучка: текст → звук, мс", "—" if lat is None else f"{lat:.0f}")

    left, right = st.columns([3, 2])
    with left:
        tab_eeg, tab_psd = st.tabs(["📈 Волны мозга", "📊 Спектр до/после фильтра"])
        with tab_eeg:
            show_raw = st.toggle("Показать сырой сигнал (до фильтров)", key="show_raw")
            data, name = (s["raw"], "Сырой сигнал") if show_raw else (s["filt"], "После фильтров 1–40 Гц + режекция 50 Гц")
            st.plotly_chart(eeg_figure(data, CFG.fs, name), key="eeg_plot")
        with tab_psd:
            st.plotly_chart(spectrum_figure(s["raw"], s["filt"], CFG.fs), key="psd_plot")

    with right:
        st.markdown("#### Что декодер видит сейчас")
        st.markdown(f"### {VOCAB[s['top_idx']]}  `{s['top_conf']:.0%}`")
        if p.source.is_simulated:
            st.caption(f"Задумано (известно только симулятору): {VOCAB[s['truth']]}")
        st.plotly_chart(probs_figure(s["probs"]), key="probs_plot")

        st.markdown("#### Слова текущей фразы")
        st.write(" · ".join(s["words"]) if s["words"] else "—")

        st.markdown("#### Итоговое предложение")
        if s["sentences"]:
            rec = s["sentences"][-1]
            st.success(f"«{rec.text}»")
            st.caption(f"сырые слова: {', '.join(rec.words)} · построено: {rec.source} · "
                       f"{'🔊 озвучено' if rec.spoken else 'не озвучено'}")
        else:
            st.info("Пока ничего не распознано. Нажмите «Подумать» выше.")

        b1, b2, b3 = st.columns(3)
        if b1.button("🔊 Озвучить", key="btn_speak", disabled=not s["sentences"]):
            p.speak_last()
        if b2.button("✅ Завершить фразу", key="btn_final", disabled=not s["words"]):
            p.finalize_sentence()
        if b3.button("🗑 Сбросить слова", key="btn_clear", disabled=not s["words"]):
            with p.state.lock:
                p.state.words.clear()
                p.state.last_word_t = None

        if s["n_sentences"] > 1:
            with st.expander("История фраз"):
                for rec in reversed(s["sentences"][:-1]):
                    st.write(f"«{rec.text}» — {', '.join(rec.words)}")


live_view()

st.divider()
manual = st.text_input("Ввести текст вручную и озвучить (проверка динамика/голоса)")
if st.button("🔊 Озвучить введённый текст", disabled=not manual):
    pipe.speak_text(manual)
