import { memo, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import * as XLSX from "xlsx";
import { acquireWishlistDeck, getBattleStats, getCardDuplicates, getPriceSpikes, acquireWishlistDeckCard, acquireWishlistItem, addDeckWishCard, addGameSessionPlayer, analyzeCollectionDeck, assignCardToDeck, createBattle, createCard, createDeck, createGameSession, createToken, createWishlistDeck, createWishlistItem, createStorage, deleteCard, deleteBattle, deleteDeck, deleteDeckWishCard, deleteGameSession, deleteGameSessionPlayer, deleteStorage, deleteToken, deleteWishlistDeck, deleteWishlistItem, evaluateDeck, exportCards, fetchDeckIcon, finishGameSession, getCard, getCardPriceHistory, getCollectionStats, getGameSession, getGameChangers, getMe, getPriceHistory, getPortfolioHistory, getSubtypes, getTradeGainers, getTradeLosers, getTradeStable, getTradeSuggestions, importDeckList, importPrecon, importWishDeckList, listBattles, listCards, listColorCombos, listDecks, listDeckWishCards, listGameSessions, listProxyCards, listStorage, listTokens, listWishlist, listWishlistDecks, logout, previewCard, previewToken, refreshImages, refreshPrices, resetGameSession, restoreGameSession, reviveGameSessionPlayer, searchDeckWishCards, setCardCommander, setCardStorage, setPreconOriginal, suggestDecks, syncGameChangers, toggleDeckWishCardAcquired, updateCard, updateCardQuantity, updateDeck, updateGameSessionPlayer, updateSessionDuration, updateStorage, updateTokenQuantity, validateDeck } from "./services/api";
import LandingPage from "./LandingPage.jsx";
import LorePage from "./LorePage.jsx";
import "./App.css";


const SORT_OPTIONS = [
  { value: "name",              label: "Nome"      },
  { value: "set_code",          label: "Coleção"   },
  { value: "color",             label: "Cor"       },
  { value: "rarity",            label: "Raridade"  },
  { value: "quantity",          label: "Qtd"       },
  { value: "price_usd",         label: "💰 Preço"  },
  { value: "year",              label: "Ano"       },
  { value: "collection_number", label: "Nº"        },
  { value: "created_at",        label: "Recentes"  },
];
const DEFAULT_SORT = "created_at";
const DEFAULT_ORDER = "desc";

const MTG_COLORS = [
  { code: "W", cls: "w", label: "W" },
  { code: "U", cls: "u", label: "U" },
  { code: "B", cls: "b", label: "B" },
  { code: "R", cls: "r", label: "R" },
  { code: "G", cls: "g", label: "G" },
];

function toggleColor(colors, code) {
  const set = new Set((colors || "").split(",").filter(Boolean));
  if (set.has(code)) set.delete(code); else set.add(code);
  return [...set].join(",");
}

const PRICE_STALE_DAYS = 30;
function isPriceStale(card) {
  if (!card.price_usd || card.price_usd <= 0) return false;
  if (!card.price_updated_at) return true;
  return new Date(card.price_updated_at) < new Date(Date.now() - PRICE_STALE_DAYS * 86400000);
}

function colorGlowClass(colorsJSON) {
  try {
    const arr = JSON.parse(colorsJSON || "[]");
    if (!arr || arr.length === 0) return "glow-c";
    if (arr.length > 1) return "glow-multi";
    return `glow-${arr[0].toLowerCase()}`;
  } catch { return "glow-c"; }
}

function cardTypeClass(typeLine) {
  if (!typeLine) return "";
  const t = typeLine.toLowerCase();
  if (t.includes("planeswalker")) return "type-pw";
  if (t.includes("basic") && t.includes("land")) return "type-land-basic";
  if (t.includes("land")) return "type-land";
  if (t.includes("creature")) return "type-creature";
  if (t.includes("instant")) return "type-instant";
  if (t.includes("sorcery")) return "type-sorcery";
  if (t.includes("artifact")) return "type-artifact";
  if (t.includes("enchantment")) return "type-enchantment";
  if (t.includes("battle")) return "type-battle";
  return "";
}

function ColorPips({ colors }) {
  if (!colors) return null;
  const codes = colors.split(",").filter(Boolean);
  if (!codes.length) return null;
  return (
    <span className="color-pips">
      {codes.map((c) => <span key={c} className={`cp cp-${c.toLowerCase()}`}>{c}</span>)}
    </span>
  );
}

// ── Mana / card colors ──────────────────────────────────────────────────
const CARD_COLORS = [
  { icon: "white",    pt: "Branco",   code: "W" },
  { icon: "blue",     pt: "Azul",     code: "U" },
  { icon: "black",    pt: "Preto",    code: "B" },
  { icon: "red",      pt: "Vermelho", code: "R" },
  { icon: "green",    pt: "Verde",    code: "G" },
  { icon: "incolour", pt: "Incolor",  code: "C" },
];

const PTBR_TO_ICON = {
  branco: "white", azul: "blue", preto: "black", preta: "black",
  verde: "green", vermelha: "red", vermelho: "red", incolor: "incolour", incolour: "incolour",
};
const ICON_TO_PTBR = {
  white: "Branco", blue: "Azul", black: "Preto", red: "Vermelho", green: "Verde", incolour: "Incolor",
};
const MTG_CODE_TO_ICON = { W: "white", U: "blue", B: "black", R: "red", G: "green", C: "incolour" };

const WISH_CARD_TYPE_ORDER = ["Criaturas", "Planeswalkers", "Instantâneos", "Feitiços", "Encantamentos", "Artefatos", "Terrenos", "Outros"];
function getWishCardCategory(typeLine) {
  if (!typeLine) return "Outros";
  const t = typeLine.toLowerCase();
  if (t.includes("creature")) return "Criaturas";
  if (t.includes("planeswalker")) return "Planeswalkers";
  if (t.includes("instant")) return "Instantâneos";
  if (t.includes("sorcery")) return "Feitiços";
  if (t.includes("enchantment")) return "Encantamentos";
  if (t.includes("artifact")) return "Artefatos";
  if (t.includes("land")) return "Terrenos";
  return "Outros";
}
function buildWishCardGroups(cards) {
  const groups = {};
  for (const card of cards) {
    const cat = getWishCardCategory(card.type_line);
    if (!groups[cat]) groups[cat] = [];
    groups[cat].push(card);
  }
  return groups;
}

function colorStrToIconSet(colorStr) {
  const parts = (colorStr || "").split(/[,/]+/).map((s) => s.trim().toLowerCase());
  const set = new Set();
  for (const p of parts) {
    const icon = PTBR_TO_ICON[p];
    if (icon) set.add(icon);
  }
  return set;
}

function iconSetToColorStr(iconSet) {
  return [...iconSet].map((icon) => ICON_TO_PTBR[icon]).filter(Boolean).join("/");
}

function parseCardColorIcons(card) {
  if (card.colors && card.colors !== "[]" && card.colors !== "") {
    try {
      const arr = JSON.parse(card.colors);
      if (Array.isArray(arr) && arr.length > 0) {
        return [...new Set(arr.map((c) => MTG_CODE_TO_ICON[c.toUpperCase()]).filter(Boolean))];
      }
    } catch {}
  }
  if (!card.color) return [];
  return [...colorStrToIconSet(card.color)];
}

function PriceSparkline({ data }) {
  if (!data || data.length < 2) return null;
  const prices = data.map(p => p.price_usd);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const W = 220, H = 48, PAD = 4;
  const range = max - min || 1;
  const pts = prices.map((v, i) => {
    const x = PAD + (i / (prices.length - 1)) * (W - PAD * 2);
    const y = H - PAD - ((v - min) / range) * (H - PAD * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
  const last = prices[prices.length - 1];
  const first = prices[0];
  const color = last >= first ? "#4ade80" : "#f87171";
  return (
    <div className="price-sparkline-wrap">
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{display:"block",overflow:"visible"}}>
        <polyline points={pts} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
        {prices.map((v, i) => {
          const x = PAD + (i / (prices.length - 1)) * (W - PAD * 2);
          const y = H - PAD - ((v - min) / range) * (H - PAD * 2);
          return i === prices.length - 1
            ? <circle key={i} cx={x.toFixed(1)} cy={y.toFixed(1)} r="3" fill={color} />
            : null;
        })}
      </svg>
      <div className="price-sparkline-labels">
        <span style={{color:"var(--text-dim)"}}>{data[0].date}</span>
        <span style={{color}}>${last.toFixed(2)} {last > first ? "▲" : last < first ? "▼" : "—"}</span>
        <span style={{color:"var(--text-dim)"}}>{data[data.length - 1].date}</span>
      </div>
    </div>
  );
}

function CardColorIcons({ card }) {
  const icons = parseCardColorIcons(card);
  if (!icons.length) return null;
  return (
    <span className="card-color-icons">
      {icons.map((icon) => (
        <img key={icon} src={`/mana-icons/${icon}.svg`} className="mana-icon" alt={icon} />
      ))}
    </span>
  );
}

// Converte um card (com colors JSON ou color PT) para string de códigos WUBRG separados por vírgula
function colorToWUBRGCodes(card) {
  if (card.colors && card.colors !== "[]" && card.colors !== "") {
    try {
      const arr = JSON.parse(card.colors);
      if (Array.isArray(arr) && arr.length > 0) return arr.join(",");
    } catch {}
  }
  const PT_TO_CODE = { branco: "W", azul: "U", preto: "B", preta: "B", vermelho: "R", vermelha: "R", verde: "G", incolor: "C" };
  return (card.color || "").split(/[,/]+/).map(s => PT_TO_CODE[s.trim().toLowerCase()]).filter(Boolean).join(",");
}

function ManaColorPicker({ value, onChange }) {
  // value é uma string de códigos WUBRG separados por vírgula: "W,U,B"
  const active = new Set((value || "").split(",").filter(Boolean));
  return (
    <div className="mana-color-picker">
      <span className="mana-color-picker-label">Cor</span>
      <div className="mana-color-picker-row">
        {CARD_COLORS.map(({ icon, pt, code }) => (
          <button key={code} type="button" title={pt} aria-label={pt}
            className={`mana-picker-btn${active.has(code) ? " active" : ""}`}
            onClick={() => {
              const s = new Set(active);
              if (s.has(code)) s.delete(code); else s.add(code);
              onChange([...s].join(","));
            }}
          >
            <img src={`/mana-icons/${icon}.svg`} alt={pt} />
          </button>
        ))}
      </div>
    </div>
  );
}

// ── Rarity display helpers ───────────────────────────────────────────────
const RARITY_LABEL = { M: "Mythic", R: "Rare", U: "Uncommon", C: "Common", L: "Land", T: "Token", "?": "Sem raridade" };
const RARITY_COLOR = { M: "#e07030", R: "#c89b3c", U: "#5ab4cc", C: "#9a9a9a", L: "#78a060", T: "#a878cc", "?": "#5a4830" };
const COLOR_NAME   = { W: "Branco", U: "Azul", B: "Preto", R: "Vermelho", G: "Verde", C: "Incolor" };
const COLOR_HEX    = { W: "#f5e6c8", U: "#5ab4cc", B: "#9080b0", R: "#e05050", G: "#70b860", C: "#a0a0a0" };

function StatsPanel({ stats, loading }) {
  if (loading) return (
    <div className="stats-panel stats-loading">
      <span className="eval-spinner">⚙</span>
      <span>Calculando estatísticas…</span>
    </div>
  );
  if (!stats) return null;

  const winRate = stats.battle_total > 0
    ? Math.round((stats.battle_wins / stats.battle_total) * 100) : null;

  const maxRarityQty = Math.max(...(stats.by_rarity ?? []).map(r => r.quantity), 1);

  return (
    <div className="stats-panel">
      {/* ── Row 1: números grandes ── */}
      <div className="stats-top">
        <div className="stat-box">
          <span className="stat-num">{(stats.total_quantity ?? 0).toLocaleString("pt-BR")}</span>
          <span className="stat-lbl">cartas totais</span>
        </div>
        <div className="stat-box">
          <span className="stat-num">{(stats.unique_cards ?? 0).toLocaleString("pt-BR")}</span>
          <span className="stat-lbl">únicas</span>
        </div>
        <div className="stat-box stat-foil">
          <span className="stat-num">✦ {stats.foil_quantity ?? 0}</span>
          <span className="stat-lbl">foil ({stats.foil_count ?? 0} cartas)</span>
        </div>
        <div className="stat-box stat-value">
          <span className="stat-num">
            {stats.estimated_value_usd > 0
              ? `$${stats.estimated_value_usd.toFixed(2)}`
              : "—"}
          </span>
          <span className="stat-lbl">
            valor est.{stats.priced_cards > 0 && stats.priced_cards < stats.unique_cards
              ? ` (${stats.priced_cards} cartas)` : ""}
          </span>
        </div>
      </div>

      {/* ── Row 2: raridades ── */}
      {stats.by_rarity?.length > 0 && (
        <div className="stats-section">
          <h4 className="stats-section-title">Raridade</h4>
          <div className="stats-rarity-bars">
            {stats.by_rarity.map(r => (
              <div key={r.rarity} className="rarity-row">
                <span className="rarity-row-label" style={{ color: RARITY_COLOR[r.rarity] ?? "#888" }}>
                  {RARITY_LABEL[r.rarity] ?? r.rarity}
                </span>
                <div className="rarity-bar-track">
                  <div className="rarity-bar-fill"
                    style={{ width: `${(r.quantity / maxRarityQty) * 100}%`, background: RARITY_COLOR[r.rarity] ?? "#888" }} />
                </div>
                <span className="rarity-row-count">{r.quantity.toLocaleString("pt-BR")}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Row 3: cores ── */}
      {stats.by_color?.length > 0 && (
        <div className="stats-section">
          <h4 className="stats-section-title">Cores</h4>
          <div className="stats-colors">
            {stats.by_color.map(c => (
              <div key={c.color} className="color-chip">
                <img src={`/mana/${c.color.toLowerCase() === "c" ? "incolour" : c.color.toLowerCase()}.svg`}
                  alt={c.color} className="color-chip-icon" onError={e => { e.target.style.display = "none"; }} />
                <span className="color-chip-name" style={{ color: COLOR_HEX[c.color] ?? "#888" }}>
                  {COLOR_NAME[c.color] ?? c.color}
                </span>
                <span className="color-chip-count">{c.count.toLocaleString("pt-BR")}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Row 4: top sets ── */}
      {stats.top_sets?.length > 0 && (
        <div className="stats-section">
          <h4 className="stats-section-title">Top Sets</h4>
          <div className="stats-sets">
            {stats.top_sets.map(s => (
              <span key={s.set_code} className="set-chip" title={`${s.count} únicas · ${s.quantity} cópias`}>
                {s.set_code} <em>{s.count}</em>
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ── AI Evaluation renderers ───────────────────────────────────────────────

function renderInlineBold(text) {
  const parts = text.split(/\*\*(.+?)\*\*/g);
  return parts.map((part, i) => (i % 2 === 1 ? <strong key={i}>{part}</strong> : part));
}

function renderEvalMarkdown(text) {
  if (!text) return null;
  const lines = text.split("\n");
  const elements = [];
  let listItems = [];

  const flushList = (key) => {
    if (listItems.length > 0) {
      elements.push(<ul key={`ul-${key}`} className="eval-list">{listItems}</ul>);
      listItems = [];
    }
  };

  lines.forEach((line, i) => {
    const t = line.trim();
    if (t.startsWith("## ")) {
      flushList(i);
      elements.push(<h3 key={i} className="eval-heading">{t.slice(3)}</h3>);
    } else if (t.startsWith("- ")) {
      listItems.push(<li key={i}>{renderInlineBold(t.slice(2))}</li>);
    } else if (t === "") {
      flushList(i);
    } else {
      flushList(i);
      elements.push(<p key={i} className="eval-para">{renderInlineBold(t)}</p>);
    }
  });
  flushList("end");
  return elements;
}

function EvalChips({ items }) {
  if (!items || items.length === 0) return <span className="ej-empty">—</span>;
  return (
    <div className="ej-chips">
      {items.map((item, i) => <span key={i} className="ej-chip">{item}</span>)}
    </div>
  );
}

function EvalCardList({ items }) {
  if (!items || items.length === 0) return <span className="ej-empty">Nenhuma</span>;
  return (
    <ul className="ej-card-list">
      {items.map((c, i) => <li key={i}>{c}</li>)}
    </ul>
  );
}

const BRACKET_LABELS = ["", "Casual", "Casual+", "Focado", "Otimizado", "Competitivo (cEDH)"];
const BRACKET_COLORS = ["", "#4a7a3a", "#5a6a2a", "#8a6020", "#9a3a20", "#7a2080"];

function EvalJSONView({ data }) {
  const bracketColor = BRACKET_COLORS[data.bracket] || "#555";
  const bracketLabel = BRACKET_LABELS[data.bracket] || `Bracket ${data.bracket}`;

  function BoolBadge({ val }) {
    return val
      ? <span className="ej-bool-yes">Sim</span>
      : <span className="ej-bool-no">Não</span>;
  }

  return (
    <div className="ej-root">

      {/* ── Arquétipos ── */}
      <div className="ej-archetypes">
        <div className="ej-arch-main">{data.arch_principal || "—"}</div>
        {data.arch_secundary && <div className="ej-arch-sec">{data.arch_secundary}</div>}
      </div>

      {/* ── Plano de jogo ── */}
      <div className="ej-section">
        <div className="ej-row2">
          <div className="ej-block">
            <div className="ej-label">Plano de Jogo</div>
            <p className="ej-text">{data.game_plan}</p>
          </div>
          <div className="ej-block">
            <div className="ej-label">Como Vence</div>
            <p className="ej-text">{data.win_condition}</p>
          </div>
        </div>
        <div className="ej-row2">
          <div className="ej-block">
            <div className="ej-label">Recuperação de Recursos</div>
            <p className="ej-text">{data.resource_recovery}</p>
          </div>
          {data.has_plan_b && (
            <div className="ej-block">
              <div className="ej-label">Plano B</div>
              <p className="ej-text">{data.plan_b || "—"}</p>
            </div>
          )}
        </div>
      </div>

      {/* ── Características ── */}
      <div className="ej-section">
        <div className="ej-traits">
          <div className="ej-trait"><span className="ej-trait-label">Possui Explosão</span><BoolBadge val={data.has_explosion} /></div>
          <div className="ej-trait"><span className="ej-trait-label">Possui Engine</span><BoolBadge val={data.has_engine} /></div>
          <div className="ej-trait"><span className="ej-trait-label">Possui Plano B</span><BoolBadge val={data.has_plan_b} /></div>
          <div className="ej-trait"><span className="ej-trait-label">Dep. do Comandante</span><span className="ej-trait-val">{data.commander_dependency || "—"}</span></div>
        </div>
      </div>

      {/* ── Velocidade ── */}
      {data.speed && (
        <div className="ej-section">
          <div className="ej-label">Velocidade</div>
          <div className="ej-speed">
            <div className="ej-speed-phase">
              <div className="ej-speed-tag ej-speed-early">Early</div>
              <p className="ej-speed-text">{data.speed.early || "—"}</p>
            </div>
            <div className="ej-speed-phase">
              <div className="ej-speed-tag ej-speed-mid">Mid</div>
              <p className="ej-speed-text">{data.speed.mid || "—"}</p>
            </div>
            <div className="ej-speed-phase">
              <div className="ej-speed-tag ej-speed-late">Late</div>
              <p className="ej-speed-text">{data.speed.late || "—"}</p>
            </div>
          </div>
        </div>
      )}

      {/* ── Mecânicas, Keywords, Tribos ── */}
      <div className="ej-section ej-row3">
        <div className="ej-block">
          <div className="ej-label">Mecânicas</div>
          <EvalChips items={data.mechanics} />
        </div>
        <div className="ej-block">
          <div className="ej-label">Keywords</div>
          <EvalChips items={data.keywords} />
        </div>
        <div className="ej-block">
          <div className="ej-label">Tribos</div>
          <EvalChips items={data.tribes} />
        </div>
      </div>

      {/* ── Análise de cartas ── */}
      <div className="ej-section">
        <div className="ej-label ej-section-title">Análise de Cartas</div>
        <div className="ej-cards-grid">
          <div className="ej-card-group ej-cg-core">
            <div className="ej-cg-header">🔑 Núcleo do Deck</div>
            <EvalCardList items={data.core_cards} />
          </div>
          <div className="ej-card-group ej-cg-win">
            <div className="ej-cg-header">🏆 Win Conditions</div>
            <EvalCardList items={data.win_condition_cards} />
          </div>
          <div className="ej-card-group">
            <div className="ej-cg-header">⚡ Aceleram</div>
            <EvalCardList items={data.acceleration_cards} />
          </div>
          <div className="ej-card-group">
            <div className="ej-cg-header">📚 Geram Vantagem</div>
            <EvalCardList items={data.advantage_cards} />
          </div>
          <div className="ej-card-group">
            <div className="ej-cg-header">🛡 Protegem</div>
            <EvalCardList items={data.protection_cards} />
          </div>
          <div className="ej-card-group">
            <div className="ej-cg-header">✂ Removem</div>
            <EvalCardList items={data.removal_cards} />
          </div>
          <div className="ej-card-group">
            <div className="ej-cg-header">⚙ Engine</div>
            <EvalCardList items={data.engine_cards} />
          </div>
          <div className="ej-card-group ej-cg-never">
            <div className="ej-cg-header">💎 Nunca Removeria</div>
            <EvalCardList items={data.never_remove_cards} />
          </div>
          <div className="ej-card-group">
            <div className="ej-cg-header">🔄 Opcionais</div>
            <EvalCardList items={data.optional_cards} />
          </div>
          {data.weak_cards && data.weak_cards.length > 0 && (
            <div className="ej-card-group ej-cg-weak">
              <div className="ej-cg-header">⚠ Parecem Fracas</div>
              <EvalCardList items={data.weak_cards} />
            </div>
          )}
          {data.displaced_cards && data.displaced_cards.length > 0 && (
            <div className="ej-card-group ej-cg-displaced">
              <div className="ej-cg-header">🚫 Deslocadas</div>
              <EvalCardList items={data.displaced_cards} />
            </div>
          )}
        </div>
      </div>

      {/* ── Bracket ── */}
      <div className="ej-section ej-bracket-section">
        <div className="ej-bracket-badge" style={{ background: bracketColor }}>
          <span className="ej-bracket-num">{data.bracket}</span>
          <span className="ej-bracket-name">{bracketLabel}</span>
        </div>
        <p className="ej-text ej-bracket-exp">{data.bracket_explanation}</p>
      </div>

    </div>
  );
}

const EVAL_TOP_LEVEL_FIELDS = [
  "mechanics", "keywords", "tribes", "core_cards", "displaced_cards",
  "win_condition_cards", "advantage_cards", "acceleration_cards",
  "protection_cards", "removal_cards", "engine_cards", "never_remove_cards",
  "optional_cards", "weak_cards", "bracket", "bracket_explanation",
];

function normalizeEvalData(data) {
  const result = { ...data };
  // Quando a IA aninhou listas de cartas dentro de `speed`, eleva para o topo
  if (data.speed && typeof data.speed === "object") {
    for (const field of EVAL_TOP_LEVEL_FIELDS) {
      if (result[field] === undefined && data.speed[field] !== undefined) {
        result[field] = data.speed[field];
      }
    }
    result.speed = { early: data.speed.early, mid: data.speed.mid, late: data.speed.late };
  }
  return result;
}

function renderEvalContent(text) {
  if (!text) return null;
  try {
    const raw = JSON.parse(text);
    if (raw && typeof raw === "object" && raw.arch_principal) {
      return <EvalJSONView data={normalizeEvalData(raw)} />;
    }
  } catch (_) { /* não é JSON, usa markdown */ }
  return renderEvalMarkdown(text);
}

// ── Deck theme colors ───────────────────────────────────────────────────
const DECK_THEME_COLORS = [
  { id: "",          label: "Nenhuma"                                                                           },
  // ── Neutros ──
  { id: "pearl",     label: "Branco",          bg: "#181614", border: "#b0a898", text: "#eeeade", swatch: "#ccc4b4" },
  { id: "silver",    label: "Prata",           bg: "#0e1218", border: "#384858", text: "#a0b8c8", swatch: "#607888" },
  { id: "smoke",     label: "Cinza",           bg: "#0e0e10", border: "#404048", text: "#a0a0b0", swatch: "#606068" },
  { id: "obsidian",  label: "Preto",           bg: "#07060e", border: "#28203c", text: "#7a6092", swatch: "#0e0b1c" },
  // ── Quentes ──
  { id: "crimson",   label: "Vermelho",        bg: "#3a0c0c", border: "#7a2020", text: "#ff9090", swatch: "#992020" },
  { id: "wine",      label: "Vinho",           bg: "#1a0510", border: "#6a1030", text: "#d06080", swatch: "#7a1838" },
  { id: "coral",     label: "Coral",           bg: "#2a0c08", border: "#9a3828", text: "#f8907a", swatch: "#b04030" },
  { id: "ember",     label: "Laranja",         bg: "#280e04", border: "#904010", text: "#f09050", swatch: "#a84810" },
  { id: "copper",    label: "Cobre",           bg: "#1a0c04", border: "#7a4010", text: "#d88040", swatch: "#904818" },
  { id: "gold",      label: "Dourado",         bg: "#221404", border: "#805010", text: "#e8c060", swatch: "#a06818" },
  { id: "bronze",    label: "Bronze",          bg: "#140c02", border: "#604010", text: "#b07838", swatch: "#704c18" },
  { id: "brown",     label: "Marrom",          bg: "#160c04", border: "#5a3010", text: "#c09060", swatch: "#6a3c14" },
  { id: "sand",      label: "Areia",           bg: "#1c1408", border: "#7a6020", text: "#d8c080", swatch: "#907830" },
  { id: "bone",      label: "Marfim",          bg: "#1c1608", border: "#6a5828", text: "#e0d8b0", swatch: "#7a6830" },
  { id: "yellow",    label: "Amarelo",         bg: "#1c1400", border: "#7a6020", text: "#f8e080", swatch: "#f6c100" },
  // ── Rosa / Roxo ──
  { id: "rose",      label: "Rosa",            bg: "#280a18", border: "#8a1e50", text: "#f080b0", swatch: "#a02860" },
  { id: "lilac",     label: "Lilás",           bg: "#140a1c", border: "#6048a0", text: "#d0b0f0", swatch: "#7058b0" },
  { id: "lavender",  label: "Lavanda",         bg: "#100a28", border: "#5040a0", text: "#c0b0f8", swatch: "#6050b8" },
  { id: "violet",    label: "Roxo",            bg: "#150a28", border: "#4a2890", text: "#c090f0", swatch: "#5a30a8" },
  // ── Azul ──
  { id: "midnight",  label: "Meia-noite",      bg: "#030510", border: "#0c1848", text: "#4060c0", swatch: "#102060" },
  { id: "navy",      label: "Azul-Marinho",    bg: "#030818", border: "#0c2060", text: "#5080e0", swatch: "#103078" },
  { id: "sapphire",  label: "Azul",            bg: "#081428", border: "#1a4080", text: "#80c0ff", swatch: "#204898" },
  { id: "petrol",    label: "Petróleo",        bg: "#04121c", border: "#0c5068", text: "#50c0d8", swatch: "#0c6070" },
  { id: "teal",      label: "Turquesa",        bg: "#041820", border: "#0c6878", text: "#60d0c8", swatch: "#0c7888" },
  { id: "mint",      label: "Menta",           bg: "#04180e", border: "#0c6840", text: "#60e8b0", swatch: "#0c7848" },
  // ── Verde ──
  { id: "emerald",   label: "Verde",           bg: "#071a0c", border: "#1a5828", text: "#80d890", swatch: "#1e6830" },
  { id: "forest",    label: "Verde Floresta",  bg: "#040e06", border: "#1a4820", text: "#60b870", swatch: "#1a5020" },
  { id: "olive",     label: "Oliva",           bg: "#101204", border: "#485010", text: "#a0b050", swatch: "#586010" },
  { id: "avocado",   label: "Abacate",         bg: "#0c1804", border: "#4a7010", text: "#b8e040", swatch: "#588010" },
];

function getDeckTheme(themeId) {
  return DECK_THEME_COLORS.find((c) => c.id === themeId) || DECK_THEME_COLORS[0];
}

function getDeckItemStyle(themeId) {
  const t = getDeckTheme(themeId);
  if (!t?.bg) return {};
  return { background: t.bg, borderColor: t.border, borderLeftColor: t.border };
}

function getDeckBadgeStyle(themeId) {
  const t = getDeckTheme(themeId);
  if (!t?.bg) return {};
  return { background: t.bg, borderColor: t.border, color: t.text };
}

function DropdownMenu({ label, items, open, onToggle }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    function onOutside(e) { if (ref.current && !ref.current.contains(e.target)) onToggle(); }
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [open, onToggle]);
  return (
    <div className="toolbar-dropdown" ref={ref}>
      <button type="button" className={`toolbar-menu-btn${open ? " open" : ""}`} onClick={onToggle}>{label}</button>
      {open && (
        <div className="toolbar-menu-items">
          {items.map((item, i) =>
            item.separator
              ? <div key={i} className="toolbar-menu-sep" />
              : <button key={i} type="button"
                  className={`toolbar-menu-item${item.active ? " active" : ""}`}
                  onClick={() => { item.onClick(); onToggle(); }}
                  disabled={item.disabled}>
                  {item.label}
                </button>
          )}
        </div>
      )}
    </div>
  );
}

function NavGroup({ groupId, icon, label, tabs, activeTab, onSelect, openId, onToggle, badge }) {
  const isGroupActive = tabs.some(t => t.id === activeTab);
  const isOpen = openId === groupId;
  const containerRef = useRef(null);
  const dropRef     = useRef(null);
  const btnRef      = useRef(null);
  const [dropPos, setDropPos] = useState(null);

  useEffect(() => {
    if (!isOpen) {
      setDropPos(null);
      return;
    }
    // Calculate fixed position from button rect so the dropdown escapes
    // any overflow:auto ancestor (e.g. .tabs on mobile)
    if (btnRef.current) {
      const r            = btnRef.current.getBoundingClientRect();
      const w            = 180;
      const estimatedH   = tabs.length * 44 + 12; // ~44px per item + padding
      const left         = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2));
      const spaceBelow   = window.innerHeight - r.bottom;
      const top          = spaceBelow >= estimatedH
        ? r.bottom + 2          // abre para baixo
        : r.top - estimatedH - 2; // abre para cima
      setDropPos({ top, left });
    }

    function onOutside(e) {
      if (
        !containerRef.current?.contains(e.target) &&
        !dropRef.current?.contains(e.target)
      ) onToggle(null);
    }
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("touchstart", onOutside);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("touchstart", onOutside);
    };
  }, [isOpen, onToggle]);

  const activeItem = tabs.find(t => t.id === activeTab);

  return (
    <div className="nav-group" ref={containerRef}>
      <button
        ref={btnRef}
        type="button"
        className={`tab nav-group-btn${isGroupActive ? " active" : ""}${isOpen ? " open" : ""}`}
        onClick={() => onToggle(isOpen ? null : groupId)}
      >
        <span className="tab-icon">{activeItem ? activeItem.icon : icon}</span>
        <span className="tab-label">{activeItem ? activeItem.label : label}</span>
        {badge > 0 && <span className="nav-badge" title={`${badge} alerta${badge !== 1 ? "s" : ""} de preço`}>{badge}</span>}
        <span className="nav-group-chevron">{isOpen ? "▲" : "▼"}</span>
      </button>

      {isOpen && dropPos && createPortal(
        <div
          ref={dropRef}
          className="nav-group-dropdown"
          style={{ position: "fixed", top: dropPos.top, left: dropPos.left, transform: "none" }}
        >
          {tabs.map(t => (
            <button
              key={t.id}
              type="button"
              className={`nav-group-item${activeTab === t.id ? " active" : ""}`}
              onClick={() => { onSelect(t.id); onToggle(null); }}
            >
              <span className="nav-group-item-icon">{t.icon}</span>
              <span>{t.label}</span>
            </button>
          ))}
        </div>,
        document.body
      )}
    </div>
  );
}

function formatTimer(secs) {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  if (h > 0) return `${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
  return `${m}:${String(s).padStart(2,'0')}`;
}

function LifeSparkline({ history, color }) {
  if (!history || history.length < 2) return null;
  const max = Math.max(...history) + 1;
  const min = Math.min(...history, 0) - 1;
  const range = max - min || 1;
  const w = 56, h = 16;
  const pts = history.map((v, i) => {
    const x = ((i / (history.length - 1)) * w).toFixed(1);
    const y = (h - ((v - min) / range) * h).toFixed(1);
    return `${x},${y}`;
  }).join(' ');
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="life-sparkline">
      <polyline points={pts} fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" opacity="0.7" />
    </svg>
  );
}

function CommanderSearch({ selected, onSelect, onClear }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const timerRef = useRef(null);
  const wrapRef = useRef(null);

  useEffect(() => {
    if (query.length < 2) { setResults([]); setShowResults(false); return; }
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(async () => {
      setLoading(true);
      try {
        // filtra criaturas que podem ser comandantes; deduplicamos por nome (unique=prints retorna várias impressões)
        const cards = await searchDeckWishCards(`${query} t:creature is:commander`);
        const seen = new Set();
        const list = (cards ?? []).filter(c => {
          const key = c.name.toLowerCase();
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
        setResults(list);
        setShowResults(list.length > 0);
      } catch { setResults([]); setShowResults(false); }
      setLoading(false);
    }, 400);
  }, [query]);

  useEffect(() => {
    function close(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setShowResults(false);
    }
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  function handleSelect(card) {
    setQuery("");
    setResults([]);
    setShowResults(false);
    onSelect({ name: card.name, set_code: card.set, collection_number: card.number, image_url: card.image_url });
  }

  function handleClear() {
    setQuery(""); setResults([]); setShowResults(false); onClear?.();
  }

  return (
    <div className="cmd-search-wrap" ref={wrapRef}>
      {/* Campo selecionado */}
      {selected?.name && !showResults && !query && (
        <div className="cmd-search-selected-card">
          {selected.image_url && <img src={selected.image_url} className="cmd-search-preview" alt="" />}
          <div className="cmd-search-selected-info">
            <span className="cmd-search-selected-name">👑 {selected.name}</span>
            <span className="cmd-search-selected-set">{selected.set_code} #{selected.collection_number}</span>
          </div>
          <button type="button" className="cmd-search-clear" onClick={handleClear} title="Trocar">✕</button>
        </div>
      )}
      {/* Campo de busca — oculto quando já tem selecionado e não está editando */}
      {(!selected?.name || query || showResults) && (
        <div className="cmd-search-field">
          <span className="cmd-search-crown">👑</span>
          <input
            type="text"
            placeholder="Buscar comandante pelo nome…"
            value={query}
            onChange={e => { setQuery(e.target.value); if (!e.target.value) { setResults([]); setShowResults(false); } }}
            onFocus={() => { if (results.length > 0) setShowResults(true); }}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            className="cmd-search-input"
          />
          {loading && <span className="cmd-search-spinner">⟳</span>}
          {!loading && query && (
            <button type="button" className="cmd-search-clear" onClick={handleClear} title="Limpar">✕</button>
          )}
        </div>
      )}
      {/* Lista de resultados — inline, sem float */}
      {showResults && results.length > 0 && (
        <ul className="cmd-search-results">
          {results.slice(0, 8).map((card, i) => (
            <li key={i}>
              <button type="button" className="cmd-search-item" onMouseDown={e => { e.preventDefault(); handleSelect(card); }}>
                {card.image_url && <img src={card.image_url} className="cmd-search-item-img" alt="" />}
                <div className="cmd-search-item-info">
                  <span className="cmd-search-item-name">{card.printed_name || card.name}</span>
                  <span className="cmd-search-item-set">{card.set_name || card.set} · #{card.number}</span>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const DECK_COLOR_GROUPS_DEF = [
  { key: "base",  label: null },
  { key: "mono",  label: "Cores MTG (WUBRG)" },
  { key: "extra", label: "Outras cores" },
  { key: "guild", label: "Guildas de Ravnica" },
];

function DeckColorSelect({ value, onChange }) {
  const theme = getDeckTheme(value);
  return (
    <label>
      Cor do shield
      <div className="deck-color-select-row">
        {theme?.bg && <span className="deck-color-swatch" style={{ background: theme.swatch ?? theme.bg, borderColor: theme.border }} />}
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          style={theme?.bg ? { background: theme.bg, borderColor: theme.border, color: theme.text } : {}}
        >
          {DECK_THEME_COLORS.map(c => (
            <option key={c.id} value={c.id}>{c.label}</option>
          ))}
        </select>
      </div>
    </label>
  );
}

const PLAYER_COLORS = ['#3b82f6','#a855f7','#ec4899','#f59e0b','#10b981','#ef4444','#06b6d4','#84cc16'];

// ── Gráfico de linha SVG interativo para histórico de preço ──────────────────
function PriceChart({ history, width = 320, height = 90, label }) {
  const [hovered, setHovered] = useState(null);

  if (!history || history.length < 2) {
    return <div className="price-chart-empty">Dados insuficientes para o gráfico</div>;
  }

  const prices = history.map(p => p.price_usd);
  const minP = Math.min(...prices);
  const maxP = Math.max(...prices);
  const range = maxP - minP || 0.01;
  const pad = { t: 18, r: 10, b: 22, l: 46 };
  const cW = width - pad.l - pad.r;
  const cH = height - pad.t - pad.b;
  const sx = i => (i / (history.length - 1)) * cW;
  const sy = v => cH - ((v - minP) / range) * cH;
  const pts = history.map((p, i) => `${sx(i)},${sy(p.price_usd)}`).join(' ');
  const area = `M 0,${cH} ` + history.map((p, i) => `L ${sx(i)},${sy(p.price_usd)}`).join(' ') + ` L ${cW},${cH} Z`;
  const isUp = prices[prices.length - 1] >= prices[0];
  const lineColor = isUp ? '#4caf76' : '#e04830';
  const gradId = `pcg-${(label || 'c').replace(/\W/g, '').slice(0, 12)}`;

  // índices de min/max global (para sempre rotular)
  const minIdx = prices.indexOf(minP);
  const maxIdx = prices.indexOf(maxP);
  const alwaysLabel = new Set([0, history.length - 1, minIdx, maxIdx]);

  return (
    <svg width={width} height={height} className="price-chart-svg" aria-label={label || "Histórico de preço"}>
      <g transform={`translate(${pad.l},${pad.t})`}>
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={lineColor} stopOpacity="0.22" />
            <stop offset="100%" stopColor={lineColor} stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {/* axes */}
        <line x1="0" y1="0" x2="0" y2={cH} stroke="var(--border)" strokeWidth="1" />
        <line x1="0" y1={cH} x2={cW} y2={cH} stroke="var(--border)" strokeWidth="1" />
        {/* area + line */}
        <path d={area} fill={`url(#${gradId})`} />
        <polyline points={pts} fill="none" stroke={lineColor} strokeWidth="1.8"
          strokeLinejoin="round" strokeLinecap="round" />
        {/* Y labels */}
        <text x="-4" y={cH} textAnchor="end" fontSize="9" fill="var(--text-muted)">${minP.toFixed(2)}</text>
        <text x="-4" y="8" textAnchor="end" fontSize="9" fill="var(--text-muted)">${maxP.toFixed(2)}</text>
        {/* X labels */}
        <text x="0" y={cH + 15} textAnchor="start" fontSize="8" fill="var(--text-muted)">{history[0].date.slice(5)}</text>
        <text x={cW} y={cH + 15} textAnchor="end" fontSize="8" fill="var(--text-muted)">{history[history.length - 1].date.slice(5)}</text>

        {/* dots + permanent labels for key points + hover tooltip */}
        {history.map((p, i) => {
          const x = sx(i); const y = sy(p.price_usd);
          const isH = hovered === i;
          const always = alwaysLabel.has(i);
          // label position: above if bottom half, below if top half
          const labelY = y > cH / 2 ? y - 7 : y + 14;
          const labelAnchor = x > cW * 0.75 ? "end" : x < cW * 0.25 ? "start" : "middle";
          // tooltip box: flip left near right edge
          const ttX = x + cW * 0.65 > cW ? x - 72 : x + 8;
          const ttY = y < 22 ? y + 6 : y - 30;
          return (
            <g key={i} style={{ cursor: 'crosshair' }}
               onMouseEnter={() => setHovered(i)} onMouseLeave={() => setHovered(null)}>
              {/* larger hit area */}
              <rect x={x - 8} y={y - 8} width={16} height={16} fill="transparent" />
              {/* dot */}
              <circle cx={x} cy={y} r={isH ? 4.5 : always ? 3 : 2}
                fill={isH ? '#fff' : always ? lineColor : lineColor}
                stroke={lineColor} strokeWidth={isH ? 2 : 1.2}
                opacity={always || isH ? 1 : 0.55}
              />
              {/* permanent value label for key points (not while hovering a different point) */}
              {always && hovered === null && (
                <text x={x} y={labelY} textAnchor={labelAnchor}
                  fontSize="9" fontWeight="700" fill={lineColor}
                  style={{ paintOrder: 'stroke', stroke: 'var(--bg,#111)', strokeWidth: 3 }}>
                  ${p.price_usd.toFixed(2)}
                </text>
              )}
              {/* hover tooltip */}
              {isH && (
                <g>
                  <rect x={ttX} y={ttY} width={70} height={28} rx="5"
                    fill="var(--surface,#1e1e1e)" stroke={lineColor} strokeWidth="1" opacity="0.97" />
                  <text x={ttX + 6} y={ttY + 11} fontSize="8" fill="var(--text-muted,#aaa)">{p.date}</text>
                  <text x={ttX + 6} y={ttY + 22} fontSize="10" fontWeight="700" fill={lineColor}>
                    ${p.price_usd.toFixed(2)}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </g>
    </svg>
  );
}

const rarityColor = { M: "var(--r-m)", R: "var(--r-r)", U: "var(--r-u)", C: "var(--r-c)", L: "var(--r-l)", T: "var(--r-t)" };

function parseCMC(manaCost) {
  if (!manaCost) return 0;
  let total = 0;
  for (const sym of (manaCost.match(/\{([^}]+)\}/g) || [])) {
    const inner = sym.slice(1, -1);
    if (/^\d+$/.test(inner)) total += parseInt(inner);
    else if (!/^[XYZ]$/.test(inner) && inner !== 'C') total += 1;
  }
  return Math.min(total, 7);
}

function getCardMainType(type) {
  if (!type) return 'Other';
  const t = type.toLowerCase();
  if (t.includes('land'))         return 'Land';
  if (t.includes('creature'))     return 'Creature';
  if (t.includes('planeswalker')) return 'Planeswalker';
  if (t.includes('instant'))      return 'Instant';
  if (t.includes('sorcery'))      return 'Sorcery';
  if (t.includes('artifact'))     return 'Artifact';
  if (t.includes('enchantment'))  return 'Enchantment';
  return 'Other';
}

function AnimatedNumber({ value, prefix = '', suffix = '', decimals = 0 }) {
  const [display, setDisplay] = useState(0);
  useEffect(() => {
    if (!value) { setDisplay(0); return; }
    const start = Date.now();
    const duration = 800;
    const from = 0;
    function tick() {
      const elapsed = Date.now() - start;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(from + (value - from) * eased);
      if (progress < 1) requestAnimationFrame(tick);
      else setDisplay(value);
    }
    requestAnimationFrame(tick);
  }, [value]);
  const formatted = decimals > 0 ? display.toFixed(decimals) : Math.round(display).toLocaleString('pt-BR');
  return <span>{prefix}{formatted}{suffix}</span>;
}

function ManaCurveChart({ cards }) {
  const counts = Array(8).fill(0);
  for (const c of cards) {
    if (c.type && c.type.toLowerCase().includes('land')) continue;
    const cmc = parseCMC(c.mana_cost);
    counts[cmc] = (counts[cmc] || 0) + (c.quantity || 1);
  }
  const max = Math.max(...counts, 1);
  const labels = ['0','1','2','3','4','5','6','7+'];
  const COLOR_STEPS = ['#4a9eff','#4a9eff','#9b6bff','#c97aff','#ff7a4a','#ff4a4a','#cc3333','#aa2222'];
  return (
    <div className="mc-chart">
      {counts.map((n, i) => (
        <div key={i} className="mc-bar-col">
          <div className="mc-count">{n > 0 ? n : ''}</div>
          <div className="mc-bar-wrap">
            <div className="mc-bar" style={{ height: `${(n / max) * 100}%`, background: COLOR_STEPS[i] }} />
          </div>
          <div className="mc-label">{labels[i]}</div>
        </div>
      ))}
    </div>
  );
}

function DeckTypeChart({ cards }) {
  const counts = {};
  for (const c of cards) {
    const t = getCardMainType(c.type);
    counts[t] = (counts[t] || 0) + (c.quantity || 1);
  }
  const order = ['Creature','Land','Instant','Sorcery','Artifact','Enchantment','Planeswalker','Other'];
  const typeColors = { Creature:'#4a9eff', Land:'#7cbb6a', Instant:'#c97aff', Sorcery:'#ff7a4a', Artifact:'#aaaaaa', Enchantment:'#f0c040', Planeswalker:'#ff4a9e', Other:'#666' };
  const total = Object.values(counts).reduce((a,b)=>a+b,0) || 1;
  return (
    <div className="mc-type-chart">
      {order.filter(t => counts[t]).map(t => (
        <div key={t} className="mc-type-row">
          <span className="mc-type-label">{t}</span>
          <div className="mc-type-bar-wrap">
            <div className="mc-type-bar" style={{ width: `${(counts[t]/total)*100}%`, background: typeColors[t] }} />
          </div>
          <span className="mc-type-count">{counts[t]}</span>
        </div>
      ))}
    </div>
  );
}

function MovementRow({ item, onHistory }) {
  const up = item.direction === "up";
  return (
    <tr className="trade-row" onClick={() => onHistory(item)}>
      <td className="trade-cell-name">
        {item.image_url && <img src={item.image_url} alt="" className="trade-thumb" />}
        <div>
          <div className="trade-name">{item.name}{item.foil && <span className="foil-text"> ✦</span>}</div>
          <div className="trade-meta">
            <span className="trade-set">{(item.set_code||"").toUpperCase()}</span>
            {item.rarity && <span className="rarity" style={{color: rarityColor[item.rarity]}}>{item.rarity}</span>}
            <span className="trade-qty">×{item.quantity}</span>
          </div>
        </div>
      </td>
      <td className="trade-cell-price trade-price-prev">${item.prev_price.toFixed(2)}</td>
      <td className="trade-cell-price trade-price-curr">${item.current_price.toFixed(2)}</td>
      <td className={`trade-cell-pct ${up ? "trade-up" : "trade-down"}`}>
        {up ? "▲" : "▼"} {Math.abs(item.change_pct).toFixed(1)}%
      </td>
      <td className="trade-cell-hist"><button type="button" className="trade-hist-btn" onClick={e => { e.stopPropagation(); onHistory(item); }}>📊</button></td>
    </tr>
  );
}

function MovementTable({ data, loading, emptyMsg, onHistory, search, rarityFilter, foilFilter, sortKey, sortOrder, onSortChange }) {
  if (loading) return <div className="trade-loading">Carregando…</div>;
  if (!data) return null;

  let rows = data;
  if (search) { const q = search.toLowerCase(); rows = rows.filter(r => r.name.toLowerCase().includes(q) || (r.set_code||"").toLowerCase().includes(q)); }
  if (rarityFilter) rows = rows.filter(r => r.rarity === rarityFilter);
  if (foilFilter === "1") rows = rows.filter(r => r.foil);
  if (foilFilter === "0") rows = rows.filter(r => !r.foil);

  const sk = sortKey || "change_pct";
  const so = sortOrder || "desc";
  rows = [...rows].sort((a, b) => {
    const av = a[sk] ?? 0, bv = b[sk] ?? 0;
    if (typeof av === "string") return so === "asc" ? av.localeCompare(bv) : bv.localeCompare(av);
    return so === "asc" ? av - bv : bv - av;
  });

  function SortTh({ field, label }) {
    const active = sk === field;
    const icon = !active ? "" : so === "asc" ? " ↑" : " ↓";
    return (
      <th className={`trade-th-sortable${active ? " trade-th-active" : ""}`}
        onClick={() => onSortChange && onSortChange(field)}>
        {label}{icon}
      </th>
    );
  }

  if (rows.length === 0) return <div className="trade-empty">{data.length === 0 ? emptyMsg : "Nenhuma carta com esse filtro."}</div>;
  return (
    <div className="trade-table-wrap">
      <table className="trade-table">
        <thead><tr>
          <SortTh field="name" label="Carta" />
          <SortTh field="prev_price" label="Anterior" />
          <SortTh field="current_price" label="Atual" />
          <SortTh field="change_pct" label="Variação" />
          <th></th>
        </tr></thead>
        <tbody>{rows.map(item => <MovementRow key={item.card_id} item={item} onHistory={onHistory} />)}</tbody>
      </table>
    </div>
  );
}

// Componente isolado para cada linha do lote — memo evita re-render do App inteiro
// quando o usuário clica no stepper, foil ou idioma de uma entrada.
const BatchEntryRow = memo(function BatchEntryRow({ en, i, globalFoil, globalLang, validation, onQtyChange, onFoilToggle, onLangChange, onRemove }) {
  const entryFoil = en.foil !== undefined ? en.foil : globalFoil;
  const entryLang = en.language || globalLang;
  const entryQty  = en.quantity || 1;
  const hasOverride = en.foil !== undefined || en.language || (en.quantity && en.quantity > 1);
  const v = validation || {};
  return (
    <li className={`batch-entry-item${hasOverride ? " batch-entry-override" : ""}`}>
      <span className="batch-entry-num">{i + 1}</span>
      <span className="batch-entry-set">{en.set_code}</span>
      <span className="batch-entry-col">#{en.collection_number}</span>
      <span className={`batch-entry-valid bev-${v.status || "idle"}`}>
        {v.status === "loading" ? "⟳"
          : v.status === "found" ? <span title={v.formData?.name}>✓</span>
          : v.status === "notfound" ? "✗" : ""}
      </span>
      <div className="batch-entry-stepper">
        <button type="button" className="bqs-btn" onClick={() => onQtyChange(en.id, Math.max(1, entryQty - 1))}>−</button>
        <span className="bqs-val">{entryQty}</span>
        <button type="button" className="bqs-btn" onClick={() => onQtyChange(en.id, Math.min(99, entryQty + 1))}>+</button>
      </div>
      <button type="button" className={`batch-entry-foil-btn${entryFoil ? " active" : ""}`}
        title={entryFoil ? "Foil (clique para remover)" : "Normal (clique para foil)"}
        onClick={() => onFoilToggle(en.id, !entryFoil)}>✦</button>
      <select className="batch-entry-lang" value={entryLang} title="Idioma desta carta"
        onChange={e => onLangChange(en.id, e.target.value)}>
        <option value="EN">EN</option>
        <option value="PT">PT</option>
        <option value="JP">JP</option>
        <option value="ES">ES</option>
        <option value="FR">FR</option>
        <option value="DE">DE</option>
      </select>
      <button type="button" className="batch-entry-remove" onClick={() => onRemove(en.id)} aria-label="Remover">✕</button>
    </li>
  );
});

function EditPlayerModal({ player, onSave, onClose }) {
  const [name, setName] = useState(player.name ?? "");
  const [shortCode, setShortCode] = useState(player.short_code ?? "");
  const [cmd, setCmd] = useState(
    player.commander_name
      ? { name: player.commander_name, set_code: player.commander_set_code, collection_number: player.commander_collection_number, image_url: player.commander_image_url }
      : null
  );

  function handleSubmit(e) {
    e.preventDefault();
    if (!name.trim() || !shortCode.trim()) return;
    onSave({
      name: name.trim(),
      short_code: shortCode.trim().toUpperCase().slice(0, 3),
      commander_set_code: cmd?.set_code ?? "",
      commander_collection_number: cmd?.collection_number ?? "",
      _cmd: cmd,
    });
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div role="dialog" aria-modal="true" className="modal edit-player-modal" onClick={e => e.stopPropagation()}>
        <button className="modal-close" aria-label="Fechar" onClick={onClose}>✕</button>
        <h2>Editar jogador</h2>
        <form className="edit-player-form" onSubmit={handleSubmit}>
          <div className="ep-row-2">
            <label>
              Nome *
              <input autoFocus required value={name} onChange={e => setName(e.target.value)} placeholder="Nome do jogador" />
            </label>
            <label>
              Sigla *
              <input required maxLength={3} value={shortCode}
                style={{ textTransform: "uppercase" }}
                onChange={e => setShortCode(e.target.value.toUpperCase())}
                placeholder="ABC" />
            </label>
          </div>
          <label>Comandante</label>
          <CommanderSearch
            selected={cmd}
            onSelect={c => setCmd(c)}
            onClear={() => setCmd(null)}
          />
          <div className="ep-actions">
            <button type="submit" className="score-btn-primary">Salvar</button>
            <button type="button" className="score-btn-secondary" onClick={onClose}>Cancelar</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function App() {
  // ── Modais: Esc fecha o modal do topo ───────────────────────────────
  // Simula o clique no overlay, então as travas já existentes
  // (ex.: "não fechar durante importação") continuam valendo.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      const overlays = document.querySelectorAll(".modal-overlay, .score-counters-modal-overlay");
      const top = overlays[overlays.length - 1];
      if (top) { e.preventDefault(); top.click(); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // ── Auth ──────────────────────────────────────────────────────────────
  const [authUser, setAuthUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [sessionCreatedAt, setSessionCreatedAt] = useState(null);
  const [sessionElapsed, setSessionElapsed] = useState("");
  const [showLanding, setShowLanding] = useState(false);

  useEffect(() => {
    getMe().then((data) => {
      if (data?.user) {
        setAuthUser(data.user);
        setSessionCreatedAt(data.session_created_at);
      }
    }).finally(() => setAuthReady(true));
  }, []);

  useEffect(() => {
    if (!sessionCreatedAt) return;
    function tick() {
      const diff = Math.floor((Date.now() - new Date(sessionCreatedAt).getTime()) / 1000);
      if (diff < 60) setSessionElapsed(`${diff}s`);
      else if (diff < 3600) setSessionElapsed(`${Math.floor(diff / 60)}min`);
      else {
        const h = Math.floor(diff / 3600);
        const m = Math.floor((diff % 3600) / 60);
        setSessionElapsed(m > 0 ? `${h}h ${m}min` : `${h}h`);
      }
    }
    tick();
    const id = setInterval(tick, 30000);
    return () => clearInterval(id);
  }, [sessionCreatedAt]);

  function handleAuthEnter(user, createdAt) {
    setAuthUser(user);
    setSessionCreatedAt(createdAt);
    setAuthReady(true);
  }

  async function handleLogout() {
    await logout();
    setAuthUser(null);
    setSessionCreatedAt(null);
    setSessionElapsed("");
  }

  const [cards, setCards] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalQuantity, setTotalQuantity] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [search, setSearch] = useState("");
  const [sort, setSort] = useState(DEFAULT_SORT);
  const [order, setOrder] = useState(DEFAULT_ORDER);
  const [filterLang, setFilterLang] = useState("");
  const [filterPrerelease, setFilterPrerelease] = useState("");
  const [filterProxy, setFilterProxy] = useState("");
  const [filterCommander, setFilterCommander] = useState("");
  const [filterPriced, setFilterPriced] = useState("");
  const [filterType, setFilterType] = useState("");
  const [filterSubtype, setFilterSubtype] = useState("");
  const [subtypeOptions, setSubtypeOptions] = useState([]);
  const [filterFoil, setFilterFoil] = useState("");
  const [filterFullArt, setFilterFullArt] = useState(false);
  const [filterRarity, setFilterRarity] = useState("");
  const [filterDeck, setFilterDeck] = useState("");
  const [filterColors, setFilterColors] = useState("");
  const [filterCondition, setFilterCondition] = useState("");
  const [availableColors, setAvailableColors] = useState([]);
  const [usdToBrl, setUsdToBrl] = useState(null);
  const [statsOpen, setStatsOpen] = useState(false);
  const [stats, setStats] = useState(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [priceRefreshing, setPriceRefreshing] = useState(false);
  const [pdfExporting, setPdfExporting] = useState(false);

  // ── Multi-select ─────────────────────────────────────────────────────────
  const [selectMode, setSelectMode] = useState(false);
  const [selectedCards, setSelectedCards] = useState(new Set());
  const [lastSelectedIdx, setLastSelectedIdx] = useState(-1);
  const [bulkDeckModal, setBulkDeckModal] = useState(false);
  const [bulkProgress, setBulkProgress] = useState(null);

  // ── Saved filters ─────────────────────────────────────────────────────────
  const [savedFilters, setSavedFilters] = useState(() => {
    try { return JSON.parse(localStorage.getItem("magic_saved_filters") || "[]"); } catch { return []; }
  });
  const [saveFilterName, setSaveFilterName] = useState("");
  const [showSaveFilter, setShowSaveFilter] = useState(false);
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const [deckFiltersExpanded, setDeckFiltersExpanded] = useState(false);

  // ── Duplicates ───────────────────────────────────────────────────────────
  const [duplicateIds, setDuplicateIds] = useState(new Set());

  // ── Trade states ─────────────────────────────────────────────────────────

  const [tradeGainers, setTradeGainers] = useState(null);
  const [tradeLosers, setTradeLosers] = useState(null);
  const [tradeStable, setTradeStable] = useState(null);
  const [tradeSuggestions, setTradeSuggestions] = useState(null);
  const [portfolioHistory, setPortfolioHistory] = useState(null);
  const [tradeLoading, setTradeLoading] = useState(false);
  // filtros + ordenação das tabelas de trade
  const [tradeSearch, setTradeSearch] = useState("");
  const [tradeRarityFilter, setTradeRarityFilter] = useState("");
  const [tradeFoilFilter, setTradeFoilFilter] = useState("");
  const [tradeFiltersExpanded, setTradeFiltersExpanded] = useState(false);
  const [tradeSort, setTradeSort] = useState("change_pct");
  const [tradeSortOrder, setTradeSortOrder] = useState("desc");
  // ── Price spike alerts ────────────────────────────────────────────────────
  const [priceSpikes, setPriceSpikes] = useState(null);
  const [spikeThreshold, setSpikeThreshold] = useState(() => {
    try { return Number(localStorage.getItem("magic_spike_threshold") || "20"); } catch { return 20; }
  });
  const [spikeDismissed, setSpikeDismissed] = useState(false);
  const [tradeHistoryCard, setTradeHistoryCard] = useState(null);
  const [tradeHistoryData, setTradeHistoryData] = useState(null);
  const [tradeHistoryLoading, setTradeHistoryLoading] = useState(false);
  const [tradeHistorySearch, setTradeHistorySearch] = useState("");
  const [tradeMinPrice, setTradeMinPrice] = useState(2);

  function loadScript(src) {
    if (document.querySelector(`script[src="${src}"]`)) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src;
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }
  const [priceRefreshResult, setPriceRefreshResult] = useState(null);
  const [viewMode, setViewMode] = useState(() => localStorage.getItem("card-view-mode") || "list");
  const [confirmCard, setConfirmCard] = useState(null); // { found, card, formData }
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [deckBuilderModal, setDeckBuilderModal] = useState(false);
  const [deckBuilderLoading, setDeckBuilderLoading] = useState(false);
  const [deckBuilderResult, setDeckBuilderResult] = useState(null);
  const EMPTY_DECK_CONFIG = { format: "auto", goal: "fun", colors: "" };
  const [deckBuilderConfig, setDeckBuilderConfig] = useState(EMPTY_DECK_CONFIG);
  const [deckBuilderStep, setDeckBuilderStep] = useState("config"); // "config" | "loading" | "result"
  const [deckBuilderApproving, setDeckBuilderApproving] = useState(false);

  // ── Tela de Análise de Deck ──────────────────────────────────────────────
  const EMPTY_ANALYZE_CONFIG = { format: "auto", goal: "competitive", colors: "" };
  const [analyzeConfig, setAnalyzeConfig] = useState(EMPTY_ANALYZE_CONFIG);
  const [analyzeStep, setAnalyzeStep] = useState("config"); // config | loading | result
  const [analyzeResult, setAnalyzeResult] = useState(null);
  const [analyzeError, setAnalyzeError] = useState("");
  const [analyzeInnerTab, setAnalyzeInnerTab] = useState("selected"); // selected | rejected | list | analysis

  // ── Proxies ───────────────────────────────────────────────────────────────
  const [proxyCards, setProxyCards] = useState([]);
  const [proxyLoading, setProxyLoading] = useState(false);

  // ── Double-faced cards (DFC) ────────────────────────────────────────────
  const [flippedCards, setFlippedCards] = useState(new Set());
  const [modalFlipped, setModalFlipped] = useState(false);

  function toggleFlip(id, e) {
    if (e) { e.stopPropagation(); e.preventDefault(); }
    setFlippedCards(prev => {
      const next = new Set(prev);
      if (next.has(id)) { next.delete(id); } else { next.add(id); }
      return next;
    });
  }

  const [quickAddModal, setQuickAddModal] = useState(false);
  const [quickAddForm, setQuickAddForm] = useState({ set_code: "", collection_number: "", language: "EN", foil: false, quantity: 1, condition: "near_mint" });
  const [quickAddTab, setQuickAddTab] = useState("individual"); // "individual" | "lote"

  // Lote state
  const [batchEntries, setBatchEntries]       = useState([]);
  const [batchGlobal, setBatchGlobal]         = useState({ language: "EN", deck_id: 0, foil: false, condition: "near_mint" });
  const [batchValidation, setBatchValidation] = useState({}); // { [id]: "loading"|"found"|"notfound" }
  const [batchInputSet, setBatchInputSet] = useState("");
  const [batchInputNum, setBatchInputNum] = useState("");
  const [batchConfirm, setBatchConfirm]   = useState(null); // [{entry,found,card,formData,selected}]
  // batchSearching removido — a confirmação agora lê do cache (sem nova requisição)
  const [batchCreating, setBatchCreating]   = useState(false);

  const [openMenu, setOpenMenu] = useState(null);

  const [selectedCard, setSelectedCard] = useState(null);
  const [priceHistory, setPriceHistory] = useState([]);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [detailFromDeck, setDetailFromDeck] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [propagate, setPropagate] = useState(true);

  const [activeTab, setActiveTab] = useState("dashboard");
  const [openNavGroup, setOpenNavGroup] = useState(null);
  const [decks, setDecks] = useState([]);
  const [deckForm, setDeckForm] = useState({ name: "", description: "", commander: false, colors: "", set_code: "", theme_color: "", deck_origin: "custom" });
  const [editDeckModal, setEditDeckModal] = useState(null);

  // Filtros e paginação da listagem de decks
  const [deckListSearch, setDeckListSearch] = useState("");
  const [deckListFilterOrigin, setDeckListFilterOrigin] = useState("");
  const [deckListFilterCommander, setDeckListFilterCommander] = useState("");
  const [deckListFilterColor, setDeckListFilterColor] = useState("");
  const [deckListPage, setDeckListPage] = useState(1);
  const DECK_LIST_PAGE_SIZE = 12;

  const [managingDeck, setManagingDeck] = useState(null);
  const [edhplayCopied, setEdhplayCopied] = useState(false);
  const [deckCards, setDeckCards] = useState([]);
  const [unassignedCards, setUnassignedCards] = useState([]);
  const [unassignedPage, setUnassignedPage] = useState(1);
  const [unassignedTotalPages, setUnassignedTotalPages] = useState(1);
  const [unassignedTotal, setUnassignedTotal] = useState(0);
  const [deckSearch, setDeckSearch] = useState("");
  const [deckInnerTab, setDeckInnerTab] = useState("cards");
  const [deckValidation, setDeckValidation] = useState(null);
  const [deckValidating, setDeckValidating] = useState(false);
  const [deckTypeFilter, setDeckTypeFilter] = useState("");
  const [deckColorFilter, setDeckColorFilter] = useState("");
  const [deckSetFilter, setDeckSetFilter] = useState("");
  const [deckNameSearch, setDeckNameSearch] = useState("");
  const [deckOnlyAdded, setDeckOnlyAdded] = useState(false);
  const [deckNameInput, setDeckNameInput] = useState("");
  const [deckCardsLoading, setDeckCardsLoading] = useState(false);
  const [deckPage, setDeckPage] = useState(1);
  const [deckAnomalyModal, setDeckAnomalyModal] = useState(false);
  const [evaluating, setEvaluating] = useState(false);

  const EMPTY_IMPORT_FORM = { set_code: "", deck_name: "", language: "EN", colors: "", commander: false, theme_color: "", description: "" };
  const [importModal, setImportModal] = useState(false);
  const [importForm, setImportForm] = useState(EMPTY_IMPORT_FORM);
  const [importLoading, setImportLoading] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [importError, setImportError] = useState("");

  const [battles, setBattles] = useState([]);
  const EMPTY_BATTLE_FORM = { result: "win", opponents: ["", "", ""], player_count: 4, game_style: "Commander", deck_id: 0, deck_name: "", deck_is_mine: true, notes: "" };
  const [battleForm, setBattleForm] = useState(EMPTY_BATTLE_FORM);

  // ── Decks Desejados ───────────────────────────────────────────────────────
  const EMPTY_WISHLIST_FORM = { set_code: "", collection_number: "", foil: false, reason: "" };
  const EMPTY_ACQUIRE_FORM = { deck_id: 0, condition: "near_mint", commander: false, prerelease: false };
  const EMPTY_DECK_WISH_FORM = { name: "", format: "Commander", colors: "", note: "" };
  const [wishlistItems, setWishlistItems] = useState([]);
  const [wishlistForm, setWishlistForm] = useState(EMPTY_WISHLIST_FORM);
  const [showWishlistAdd, setShowWishlistAdd] = useState(false);
  const [wishlistSubmitting, setWishlistSubmitting] = useState(false);
  const [wishlistError, setWishlistError] = useState("");
  const [wishlistDetail, setWishlistDetail] = useState(null);
  const [wishlistAcquireFor, setWishlistAcquireFor] = useState(null);
  const [wishlistAcquireForm, setWishlistAcquireForm] = useState(EMPTY_ACQUIRE_FORM);
  const [wishlistAcquiring, setWishlistAcquiring] = useState(false);
  const [wishlistShowAcquired, setWishlistShowAcquired] = useState(true);
  // deck-wish states
  const [storageLocations, setStorageLocations] = useState([]);
  const [storageModal, setStorageModal] = useState(false);
  const [storageForm, setStorageForm] = useState({ name: "", type: "caixa", color: "", description: "" });
  const [storageEditing, setStorageEditing] = useState(null);
  const [deckWishList, setDeckWishList] = useState([]);
  const [showDeckWishAdd, setShowDeckWishAdd] = useState(false);
  const [deckWishForm, setDeckWishForm] = useState(EMPTY_DECK_WISH_FORM);
  const [deckWishSubmitting, setDeckWishSubmitting] = useState(false);
  const [deckWishError, setDeckWishError] = useState("");
  const [deckWishShowAcquired, setDeckWishShowAcquired] = useState(true);
  const [wishlistSubTab, setWishlistSubTab] = useState("cards");
  // página de cartas de um deck desejado
  const [deckWishCardsFor, setDeckWishCardsFor] = useState(null); // deck object
  const [deckWishCards, setDeckWishCards] = useState([]);
  const [deckWishCardsLoading, setDeckWishCardsLoading] = useState(false);
  // cartas de todos os decks desejados (para listagem na aba de cartas)
  const [deckWishAllCards, setDeckWishAllCards] = useState([]); // [{deck:{id,name,format,colors}, card:{...}}]
  const [deckCardSubmitting, setDeckCardSubmitting] = useState(false);
  const [deckCardError, setDeckCardError] = useState("");
  const [deckCardDetail, setDeckCardDetail] = useState(null);
  const [deckListCopied, setDeckListCopied] = useState(false);
  // busca por nome
  const [deckCardSearchQuery, setDeckCardSearchQuery] = useState("");
  const [deckCardSearchResults, setDeckCardSearchResults] = useState([]);
  const [deckCardSearchLoading, setDeckCardSearchLoading] = useState(false);
  const [deckCardSearchDone, setDeckCardSearchDone] = useState(false);
  const [deckCardSelectedCard, setDeckCardSelectedCard] = useState(null);
  const [deckCardFoil, setDeckCardFoil] = useState(false);
  // import de lista
  const [showDeckImportModal, setShowDeckImportModal] = useState(false);
  const [deckImportText, setDeckImportText] = useState("");
  const [deckImportLoading, setDeckImportLoading] = useState(false);
  const [deckImportResult, setDeckImportResult] = useState(null);

  // ── Pontuação / Life Counter ─────────────────────────────────────────────────
  const EMPTY_SESSION_FORM = { name: "", format: "Commander", starting_life: 40 };
  const EMPTY_PLAYER_ROW = { name: "", short_code: "", commander_set_code: "", commander_collection_number: "", _cmd: null };
  const [gameSessions, setGameSessions] = useState([]);
  const [activeSession, setActiveSession] = useState(null);
  const [sessionView, setSessionView] = useState("list");
  // ── Turn timer ───────────────────────────────────────────────────────────
  const [turnTimerActive, setTurnTimerActive] = useState(false);
  const [turnStartTs, setTurnStartTs] = useState(null);
  const [turnElapsed, setTurnElapsed] = useState(0);
  const [turnNumber, setTurnNumber] = useState(1);
  const [turnPlayerIdx, setTurnPlayerIdx] = useState(0);
  const [sessionForm, setSessionForm] = useState(EMPTY_SESSION_FORM);
  const [sessionPlayers, setSessionPlayers] = useState([{ ...EMPTY_PLAYER_ROW }, { ...EMPTY_PLAYER_ROW }]);
  const [sessionLoading, setSessionLoading] = useState(false);
  const [sessionError, setSessionError] = useState("");
  const [addPlayerForm, setAddPlayerForm] = useState(EMPTY_PLAYER_ROW);
  const [showAddPlayer, setShowAddPlayer] = useState(false);
  const [editPlayerModal, setEditPlayerModal] = useState(null); // null | Player
  const [playLayout, setPlayLayout] = useState(() => localStorage.getItem("playLayout") || "mesa");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [highRollState, setHighRollState] = useState(null); // null | { rolling, rolls, winnerId }
  const [lifeDeltas, setLifeDeltas] = useState({});
  const lifeDeltaKeyRef = useRef(0);
  const playPageRef = useRef(null);
  const [playerDisplayOrder, setPlayerDisplayOrder] = useState([]); // [playerId, ...]
  const [showLayoutModal, setShowLayoutModal] = useState(false);
  const [layoutModalDraft, setLayoutModalDraft] = useState({ layout: "mesa", slots: [] });
  const [layoutSelectedSlot, setLayoutSelectedSlot] = useState(null); // índice do slot selecionado no modal
  const playerTimers = useRef({});
  const playerPending = useRef({});
  const cmdByOpponentRef = useRef({});
  // null = fechado, number = player.id cujo modal de contadores está aberto
  const [counterModalPlayerId, setCounterModalPlayerId] = useState(null);
  // { [playerId]: { [opponentId]: number } } — dano por comandante, local only
  const [localCmdByOpponent, setLocalCmdByOpponent] = useState({});
  // histórico de vida por jogador (últimos 20 valores)
  const [lifeHistory, setLifeHistory] = useState({});
  // timer da sessão em segundos
  const [sessionTimerSecs, setSessionTimerSecs] = useState(0);
  const sessionTimerRef = useRef(null);
  const wakeLockRef = useRef(null);
  // wizard de criação (passo 1=config, 2=jogadores)
  const [createStep, setCreateStep] = useState(1);
  // resumo pós-jogo
  const [showGameSummary, setShowGameSummary] = useState(false);

  const EMPTY_LIST_FORM = { deck_name: "", set_code: "", language: "EN", colors: "", commander: false, theme_color: "", description: "", deck_list: "" };
  const [listModal, setListModal] = useState(false);
  const [listForm, setListForm] = useState(EMPTY_LIST_FORM);
  const [listLoading, setListLoading] = useState(false);
  const [listResult, setListResult] = useState(null);
  const [listError, setListError] = useState("");

  // ── Tokens ─────────────────────────────────────────────────────────────────
  const EMPTY_TOKEN_FORM = { set_code: "", collection_number: "", quantity: 1, foil: false, double_faced: false, back_set_code: "", back_collection_number: "" };
  const [tokenList, setTokenList] = useState([]);
  const [tokenAddModal, setTokenAddModal] = useState(false);
  const [tokenForm, setTokenForm] = useState(EMPTY_TOKEN_FORM);
  const [tokenPreviewFront, setTokenPreviewFront] = useState(null); // { found, token }
  const [tokenPreviewBack, setTokenPreviewBack] = useState(null);   // { found, token }
  const [tokenSearchingFront, setTokenSearchingFront] = useState(false);
  const [tokenSearchingBack, setTokenSearchingBack] = useState(false);
  const [tokenSearchError, setTokenSearchError] = useState("");
  const [tokenDetail, setTokenDetail] = useState(null);

  const searchTimer = useRef(null);
  const deckSearchTimer = useRef(null);
  const deckNameTimer = useRef(null);
  const deckLoadIdRef = useRef(0);

  async function loadCards(opts = {}) {
    const deckId = (opts.filterDeck ?? filterDeck) === "" ? undefined : parseInt(opts.filterDeck ?? filterDeck);
    const result = await listCards({
      q: opts.q ?? search,
      page: opts.page ?? page,
      sort: opts.sort ?? sort,
      order: opts.order ?? order,
      pageSize: 20,
      foil: opts.filterFoil ?? filterFoil,
      full_art: opts.filterFullArt ?? filterFullArt,
      rarity: opts.filterRarity ?? filterRarity,
      colors: opts.filterColors ?? filterColors,
      typeFilter: opts.filterType ?? filterType,
      subtypeFilter: opts.filterSubtype ?? filterSubtype,
      conditionFilter: opts.filterCondition ?? filterCondition,
      lang: opts.filterLang ?? filterLang,
      prerelease: opts.filterPrerelease ?? filterPrerelease,
      proxy: opts.filterProxy ?? filterProxy,
      commanderFilter: opts.filterCommander ?? filterCommander,
      priced: opts.filterPriced ?? filterPriced,
      deckId,
    });
    setCards(result.data ?? []);
    setTotal(result.total ?? 0);
    setTotalQuantity(result.total_quantity ?? 0);
    setPage(result.page ?? 1);
    setTotalPages(result.total_pages ?? 1);
  }

  async function loadDecks() {
    const data = await listDecks();
    setDecks(data ?? []);
  }

  async function loadBattles() {
    const data = await listBattles();
    setBattles(data ?? []);
  }

  async function loadBattleStats() {
    setBattleStatsLoading(true);
    try {
      const s = await getBattleStats();
      setBattleStats(s);
    } finally {
      setBattleStatsLoading(false);
    }
  }

  // ── Turn timer helpers ────────────────────────────────────────────────────
  function startTurnTimer() {
    setTurnStartTs(Date.now());
    setTurnElapsed(0);
    setTurnNumber(1);
    setTurnPlayerIdx(0);
    setTurnTimerActive(true);
  }

  function stopTurnTimer() {
    setTurnTimerActive(false);
    setTurnStartTs(null);
    setTurnElapsed(0);
    setTurnNumber(1);
    setTurnPlayerIdx(0);
  }

  function nextTurn() {
    const alive = activeSession?.players?.filter(p => !p.is_eliminated) ?? [];
    setTurnStartTs(Date.now());
    setTurnElapsed(0);
    setTurnNumber(n => n + 1);
    if (alive.length > 0) setTurnPlayerIdx(idx => (idx + 1) % alive.length);
  }

  async function loadStorage() {
    const data = await listStorage().catch(() => []);
    setStorageLocations(data ?? []);
  }

  async function handleStorageSave() {
    if (!storageForm.name.trim()) return;
    if (storageEditing) {
      await updateStorage(storageEditing.id, storageForm);
    } else {
      await createStorage(storageForm);
    }
    setStorageForm({ name: "", type: "caixa", color: "", description: "" });
    setStorageEditing(null);
    loadStorage();
  }

  async function handleStorageDelete(id) {
    if (!window.confirm("Remover este local? As cartas vinculadas ficarão sem local.")) return;
    await deleteStorage(id);
    loadStorage();
  }

  function handleStorageEdit(loc) {
    setStorageEditing(loc);
    setStorageForm({ name: loc.name, type: loc.type, color: loc.color, description: loc.description });
  }

  async function handleCardStorageChange(cardId, storageId) {
    await setCardStorage(cardId, storageId);
    setCards(prev => prev.map(c => c.id === cardId ? { ...c, storage_id: storageId } : c));
    if (deckCards) setDeckCards(prev => prev.map(c => c.id === cardId ? { ...c, storage_id: storageId } : c));
  }

  async function loadTokensList() {
    const data = await listTokens();
    setTokenList(data ?? []);
  }

  async function handleTokenSearchFront(e) {
    e.preventDefault();
    setTokenSearchingFront(true);
    setTokenSearchError("");
    setTokenPreviewFront(null);
    try {
      const result = await previewToken({ set_code: tokenForm.set_code, collection_number: tokenForm.collection_number });
      setTokenPreviewFront(result);
      if (!result.found) setTokenSearchError("Frente não encontrada na Scryfall. Verifique o código e número.");
    } catch (err) {
      setTokenSearchError(err.message || "Erro ao buscar frente");
    } finally {
      setTokenSearchingFront(false);
    }
  }

  async function handleTokenSearchBack(e) {
    e.preventDefault();
    setTokenSearchingBack(true);
    setTokenSearchError("");
    setTokenPreviewBack(null);
    try {
      const result = await previewToken({ set_code: tokenForm.back_set_code, collection_number: tokenForm.back_collection_number });
      setTokenPreviewBack(result);
      if (!result.found) setTokenSearchError("Verso não encontrado na Scryfall. Verifique o código e número.");
    } catch (err) {
      setTokenSearchError(err.message || "Erro ao buscar verso");
    } finally {
      setTokenSearchingBack(false);
    }
  }

  async function handleTokenConfirm() {
    const isSaving = tokenSearchingFront || tokenSearchingBack;
    if (isSaving) return;
    setTokenSearchingFront(true);
    try {
      const payload = {
        set_code: tokenForm.set_code,
        collection_number: tokenForm.collection_number,
        quantity: Number(tokenForm.quantity),
        foil: tokenForm.foil,
      };
      if (tokenForm.double_faced && tokenPreviewFront?.found && tokenPreviewBack?.found) {
        payload.back_set_code = tokenForm.back_set_code;
        payload.back_collection_number = tokenForm.back_collection_number;
      }
      await createToken(payload);
      setTokenPreviewFront(null);
      setTokenPreviewBack(null);
      setTokenForm(EMPTY_TOKEN_FORM);
      setTokenAddModal(false);
      await loadTokensList();
    } catch (err) {
      setTokenSearchError(err.message || "Erro ao cadastrar token");
    } finally {
      setTokenSearchingFront(false);
    }
  }

  async function handleTokenDelete(id) {
    await deleteToken(id);
    await loadTokensList();
  }

  async function handleTokenQuantityChange(tok, delta) {
    const newQty = Math.max(1, (tok.quantity || 1) + delta);
    if (newQty === tok.quantity) return;
    setTokenList(prev => prev.map(t => t.id === tok.id ? { ...t, quantity: newQty } : t));
    try {
      await updateTokenQuantity(tok.id, newQty);
    } catch {
      setTokenList(prev => prev.map(t => t.id === tok.id ? { ...t, quantity: tok.quantity } : t));
    }
  }

  async function handleBattleSubmit(e) {
    e.preventDefault();
    await createBattle(battleForm);
    setBattleForm(EMPTY_BATTLE_FORM);
    await loadBattles();
  }

  async function handleBattleDelete(id) {
    await deleteBattle(id);
    await loadBattles();
  }

  // ── Wishlist handlers ─────────────────────────────────────────────────────
  async function loadWishlist() {
    const data = await listWishlist();
    setWishlistItems(data ?? []);
  }

  async function handleWishlistCreate(e) {
    e.preventDefault();
    setWishlistSubmitting(true);
    setWishlistError("");
    try {
      await createWishlistItem(wishlistForm);
      setWishlistForm(EMPTY_WISHLIST_FORM);
      setShowWishlistAdd(false);
      await loadWishlist();
    } catch (err) {
      setWishlistError(err.message || "Erro ao adicionar à wishlist");
    } finally {
      setWishlistSubmitting(false);
    }
  }

  async function handleWishlistDelete(id) {
    await deleteWishlistItem(id);
    setWishlistDetail(null);
    await loadWishlist();
  }

  async function handleWishlistAcquire(e) {
    e.preventDefault();
    if (!wishlistAcquireFor) return;
    setWishlistAcquiring(true);
    try {
      await acquireWishlistItem(wishlistAcquireFor.id, wishlistAcquireForm);
      setWishlistAcquireFor(null);
      setWishlistDetail(null);
      await loadWishlist();
      await loadCards();
    } catch (err) {
      setWishlistError(err.message || "Erro ao adquirir carta");
    } finally {
      setWishlistAcquiring(false);
    }
  }

  // ── Deck Wish handlers ────────────────────────────────────────────────────
  async function handleDeckWishCreate(e) {
    e.preventDefault();
    setDeckWishSubmitting(true);
    setDeckWishError("");
    try {
      await createWishlistDeck(deckWishForm);
      setDeckWishForm(EMPTY_DECK_WISH_FORM);
      setShowDeckWishAdd(false);
      await loadDeckWishList();
    } catch (err) {
      setDeckWishError(err.message || "Erro ao criar deck desejado");
    } finally {
      setDeckWishSubmitting(false);
    }
  }

  async function handleDeckWishAcquire(id) {
    await acquireWishlistDeck(id);
    await loadDeckWishList();
  }

  async function handleDeckWishDelete(id) {
    await deleteWishlistDeck(id);
    await loadDeckWishList();
  }

  function resetDeckCardSearch() {
    setDeckCardSearchQuery("");
    setDeckCardSearchResults([]);
    setDeckCardSearchLoading(false);
    setDeckCardSearchDone(false);
    setDeckCardSelectedCard(null);
    setDeckCardFoil(false);
    setDeckCardError("");
  }

  async function openDeckWishCards(deck) {
    setDeckWishCardsFor(deck);
    setDeckCardDetail(null);
    resetDeckCardSearch();
    setDeckWishCardsLoading(true);
    try {
      const data = await listDeckWishCards(deck.id);
      setDeckWishCards(data ?? []);
    } finally {
      setDeckWishCardsLoading(false);
    }
  }

  function closeDeckWishCards() {
    setDeckWishCardsFor(null);
    setDeckWishCards([]);
    setDeckCardDetail(null);
    resetDeckCardSearch();
    setShowDeckImportModal(false);
    setDeckImportText("");
    setDeckImportResult(null);
  }

  async function handleDeckImport(e) {
    e.preventDefault();
    if (!deckImportText.trim() || !deckWishCardsFor) return;
    setDeckImportLoading(true);
    setDeckImportResult(null);
    try {
      const result = await importWishDeckList(deckWishCardsFor.id, deckImportText);
      setDeckImportResult(result);
      const cards = await listDeckWishCards(deckWishCardsFor.id);
      setDeckWishCards(cards ?? []);
    } catch (err) {
      setDeckImportResult({ added: 0, skipped: [], error: err.message });
    } finally {
      setDeckImportLoading(false);
    }
  }

  async function handleDeckCardSearch(e) {
    e.preventDefault();
    if (!deckCardSearchQuery.trim()) return;
    setDeckCardSearchLoading(true);
    setDeckCardSearchResults([]);
    setDeckCardSearchDone(false);
    setDeckCardSelectedCard(null);
    setDeckCardError("");
    try {
      const results = await searchDeckWishCards(deckCardSearchQuery.trim());
      setDeckCardSearchResults(results ?? []);
      setDeckCardSearchDone(true);
    } catch (err) {
      setDeckCardError(err.message || "Erro ao buscar na Scryfall");
    } finally {
      setDeckCardSearchLoading(false);
    }
  }

  async function handleAddSelectedDeckCard() {
    if (!deckCardSelectedCard || !deckWishCardsFor) return;
    setDeckCardSubmitting(true);
    setDeckCardError("");
    try {
      const card = await addDeckWishCard(deckWishCardsFor.id, {
        set_code: deckCardSelectedCard.set,
        collection_number: deckCardSelectedCard.number,
        foil: deckCardFoil,
      });
      setDeckWishCards(prev => [...prev, card]);
      resetDeckCardSearch();
    } catch (err) {
      setDeckCardError(err.message || "Carta não encontrada");
    } finally {
      setDeckCardSubmitting(false);
    }
  }

  async function handleDeleteDeckCard(cardId) {
    if (!deckWishCardsFor) return;
    await deleteDeckWishCard(deckWishCardsFor.id, cardId);
    setDeckWishCards(prev => prev.filter(c => c.id !== cardId));
  }

  async function handleToggleDeckCardAcquired(cardId, deckIdOverride) {
    const deckId = deckIdOverride ?? deckWishCardsFor?.id;
    if (!deckId) return;
    try {
      const updated = await toggleDeckWishCardAcquired(deckId, cardId);
      if (!deckIdOverride) {
        setDeckWishCards(prev => prev.map(c => c.id === cardId ? { ...c, acquired: updated.acquired } : c));
      }
      setDeckWishAllCards(prev => prev.map(e => e.card.id === cardId && e.deck.id === deckId ? { ...e, card: { ...e.card, acquired: updated.acquired } } : e));
    } catch {}
  }

  async function handleAcquireDeckCard(cardId, deckIdParam) {
    const deckId = deckIdParam ?? deckWishCardsFor?.id;
    if (!deckId) return;
    try {
      const result = await acquireWishlistDeckCard(deckId, cardId);
      // Marca como adquirida na UI local
      if (!deckIdParam) {
        setDeckWishCards(prev => prev.map(c => c.id === cardId ? { ...c, acquired: true } : c));
      }
      setDeckWishAllCards(prev => prev.map(e => e.card.id === cardId && e.deck.id === deckId ? { ...e, card: { ...e.card, acquired: true } } : e));
      // Atualiza linked_deck_id no deckWishList
      if (result.deck_id) {
        setDeckWishList(prev => prev.map(d => d.id === deckId ? { ...d, linked_deck_id: result.deck_id } : d));
      }
      // Recarrega cartas e decks reais
      await Promise.all([loadCards(), loadDecks()]);
    } catch (err) {
      alert(err.message || "Erro ao adquirir carta");
    }
  }

  function copyDeckList() {
    if (!deckWishCardsFor || deckWishCards.length === 0) return;
    const groups = buildWishCardGroups(deckWishCards);
    let text = `// ${deckWishCardsFor.name} (${deckWishCardsFor.format})\n`;
    text += `// ${deckWishCards.length} carta${deckWishCards.length !== 1 ? "s" : ""}\n\n`;
    for (const type of WISH_CARD_TYPE_ORDER) {
      const group = groups[type];
      if (!group || group.length === 0) continue;
      text += `// ${type} (${group.length})\n`;
      for (const card of group) {
        text += `1 ${card.name}${card.foil ? " *F*" : ""}\n`;
      }
      text += "\n";
    }
    navigator.clipboard.writeText(text.trim()).then(() => {
      setDeckListCopied(true);
      setTimeout(() => setDeckListCopied(false), 2000);
    });
  }

  // ── Game Session handlers ─────────────────────────────────────────────────
  async function loadGameSessions() {
    const data = await listGameSessions();
    setGameSessions(data ?? []);
  }

  async function handleCreateSession(e) {
    e.preventDefault();
    setSessionLoading(true);
    setSessionError("");
    try {
      const validPlayers = sessionPlayers.filter(p => p.name.trim() && p.short_code.trim());
      const session = await createGameSession({
        ...sessionForm,
        starting_life: Number(sessionForm.starting_life),
        players: validPlayers,
      });
      setGameSessions(prev => [session, ...prev]);
      setActiveSession(session);
      setSessionView("play");
      setPlayerDisplayOrder(session.players.map(p => p.id));
      openLayoutModal(session);
      setSessionForm(EMPTY_SESSION_FORM);
      setSessionPlayers([{ ...EMPTY_PLAYER_ROW }, { ...EMPTY_PLAYER_ROW }]);
    } catch (err) {
      setSessionError(err.message);
    } finally {
      setSessionLoading(false);
    }
  }

  async function handleOpenSession(id) {
    const session = await getGameSession(id);
    setActiveSession(session);
    setSessionView("play");
    setPlayerDisplayOrder(session.players.map(p => p.id));
    setShowGameSummary(session.status === "finished");
    setLifeHistory({});
    setSessionTimerSecs(0);
    // Inicializa mapa de dano por comandante a partir dos dados persistidos
    const initialCmdMap = {};
    session.players.forEach(p => {
      if (p.cmd_damage_by_source && Object.keys(p.cmd_damage_by_source).length > 0) {
        initialCmdMap[p.id] = { ...p.cmd_damage_by_source };
      }
    });
    setLocalCmdByOpponent(initialCmdMap);
    cmdByOpponentRef.current = initialCmdMap;
    openLayoutModal(session);
  }

  function handleUpdatePlayer(playerId, field, delta) {
    if (!activeSession || activeSession.status === "finished") return;
    const currentPlayer = activeSession.players.find(p => p.id === playerId);
    if (!currentPlayer) return;

    // Acumula no ref para não depender do closure stale do React state
    const pending = playerPending.current[playerId] ?? {
      life: currentPlayer.life,
      poison: currentPlayer.poison,
      commander_damage_received: currentPlayer.commander_damage_received,
      experience: currentPlayer.experience ?? 0,
      energy: currentPlayer.energy ?? 0,
    };

    const oldCmdDmg = pending.commander_damage_received;
    const newCmdDmg = field === "commander_damage_received" ? Math.max(0, oldCmdDmg + delta) : oldCmdDmg;
    const cmdDmgDelta = newCmdDmg - oldCmdDmg;
    const newLife = field === "life" ? pending.life + delta : pending.life - cmdDmgDelta;
    const newPoison = field === "poison" ? Math.max(0, pending.poison + delta) : pending.poison;
    const newExp = field === "experience" ? Math.max(0, pending.experience + delta) : pending.experience;
    const newEnergy = field === "energy" ? Math.max(0, pending.energy + delta) : pending.energy;

    playerPending.current[playerId] = {
      life: newLife, poison: newPoison, commander_damage_received: newCmdDmg,
      experience: newExp, energy: newEnergy,
    };

    // Atualiza UI imediatamente
    setActiveSession(prev => prev ? ({
      ...prev,
      players: prev.players.map(p => p.id === playerId
        ? { ...p, life: newLife, poison: newPoison, commander_damage_received: newCmdDmg, experience: newExp, energy: newEnergy }
        : p),
    }) : prev);

    // Registra histórico de vida
    if (field === "life" || field === "commander_damage_received") {
      setLifeHistory(prev => ({ ...prev, [playerId]: [...(prev[playerId] ?? []).slice(-19), newLife] }));
    }

    // Envia para o backend em background após pausa nas alterações
    clearTimeout(playerTimers.current[playerId]);
    const sessionId = activeSession.id;
    playerTimers.current[playerId] = setTimeout(async () => {
      const values = playerPending.current[playerId];
      delete playerPending.current[playerId];
      try {
        const cmdMap = cmdByOpponentRef.current[playerId] ?? {};
        const updated = await updateGameSessionPlayer(sessionId, playerId, { ...values, cmd_damage_by_source: cmdMap });
        // Só sincroniza status de eliminação — nunca reverte os valores exibidos
        setActiveSession(prev => prev ? ({
          ...prev,
          players: prev.players.map(p => p.id === playerId
            ? { ...p, is_eliminated: updated.is_eliminated, eliminated_reason: updated.eliminated_reason }
            : p),
        }) : prev);
      } catch {
        // Falha silenciosa: os valores exibidos estão corretos, sincroniza na próxima ação
      }
    }, 800);
  }

  async function handleSavePlayerMeta(playerId, { name, short_code, commander_set_code, commander_collection_number, _cmd }) {
    if (!activeSession) return;
    const cur = activeSession.players.find(p => p.id === playerId);
    if (!cur) return;
    const payload = {
      life: cur.life,
      poison: cur.poison,
      commander_damage_received: cur.commander_damage_received,
      experience: cur.experience ?? 0,
      energy: cur.energy ?? 0,
      name,
      short_code,
      commander_set_code: commander_set_code ?? "",
      commander_collection_number: commander_collection_number ?? "",
    };
    // Atualização otimista imediata
    setActiveSession(prev => prev ? ({
      ...prev,
      players: prev.players.map(p => p.id === playerId
        ? { ...p, name, short_code,
            commander_set_code: commander_set_code ?? "",
            commander_collection_number: commander_collection_number ?? "",
            commander_name: _cmd?.name ?? (commander_set_code ? p.commander_name : ""),
            commander_image_url: _cmd?.image_url ?? (commander_set_code ? p.commander_image_url : ""),
          }
        : p),
    }) : prev);
    setEditPlayerModal(null);
    try {
      const updated = await updateGameSessionPlayer(activeSession.id, playerId, payload);
      // Sincroniza com dados reais do backend (nome do comandante buscado no Scryfall)
      setActiveSession(prev => prev ? ({
        ...prev,
        players: prev.players.map(p => p.id === playerId ? { ...p, ...updated } : p),
      }) : prev);
    } catch { /* mantém o otimista */ }
  }

  async function handleRevivePlayer(playerId) {
    if (!activeSession || activeSession.status === "finished") return;

    // UI imediata: remove overlay de eliminação, devolve ao menos 1 de vida
    setActiveSession(prev => prev ? ({
      ...prev,
      players: prev.players.map(p => p.id === playerId
        ? { ...p, life: Math.max(p.life, 1), is_eliminated: false, eliminated_reason: '' }
        : p),
    }) : prev);

    try {
      const updated = await reviveGameSessionPlayer(activeSession.id, playerId);
      // Sincroniza vida real retornada pelo backend
      setActiveSession(prev => prev ? ({
        ...prev,
        players: prev.players.map(p => p.id === playerId
          ? { ...p, life: updated.life, is_eliminated: updated.is_eliminated, eliminated_reason: updated.eliminated_reason }
          : p),
      }) : prev);
    } catch {}
  }

  function adjustCmdByOpponent(playerId, opponentId, delta) {
    setLocalCmdByOpponent(prev => {
      const playerMap = prev[playerId] ?? {};
      const current = playerMap[opponentId] ?? 0;
      const next = Math.max(0, current + delta);
      const updated = { ...prev, [playerId]: { ...playerMap, [opponentId]: next } };
      // Mantém ref sincronizado para acesso no flush async
      cmdByOpponentRef.current = updated;
      return updated;
    });
    handleUpdatePlayer(playerId, "commander_damage_received", delta);
  }

  async function handleAddSessionPlayer(e) {
    e.preventDefault();
    if (!activeSession) return;
    setSessionError("");
    try {
      const player = await addGameSessionPlayer(activeSession.id, addPlayerForm);
      setActiveSession(prev => prev ? ({ ...prev, players: [...prev.players, player] }) : prev);
      setAddPlayerForm({ ...EMPTY_PLAYER_ROW });
      setShowAddPlayer(false);
      await loadGameSessions();
    } catch (err) {
      setSessionError(err.message);
    }
  }

  async function handleRemoveSessionPlayer(playerId) {
    if (!activeSession) return;
    try {
      await deleteGameSessionPlayer(activeSession.id, playerId);
      setActiveSession(prev => prev ? ({
        ...prev,
        players: prev.players.filter(p => p.id !== playerId),
      }) : prev);
      await loadGameSessions();
    } catch (err) {
      setSessionError(err.message);
    }
  }

  function showLifeDelta(playerId, delta) {
    const key = ++lifeDeltaKeyRef.current;
    setLifeDeltas(prev => ({ ...prev, [playerId]: { value: delta, key } }));
    setTimeout(() => {
      setLifeDeltas(prev => {
        if (prev[playerId]?.key !== key) return prev;
        const next = { ...prev };
        delete next[playerId];
        return next;
      });
    }, 1300);
  }

  function handleHighRoll() {
    if (!activeSession?.players?.length) return;
    const players = activeSession.players.filter(p => !p.is_eliminated);
    if (players.length < 2) return;

    // fase 1: rolando — valores aleatórios trocam rápido
    setHighRollState({ rolling: true, rolls: {}, winnerId: null });

    const duration   = 2200; // ms total de animação
    const interval   = 80;   // ms entre frames
    let elapsed      = 0;

    const ticker = setInterval(() => {
      elapsed += interval;
      const rolls = {};
      players.forEach(p => { rolls[p.id] = Math.floor(Math.random() * 20) + 1; });
      setHighRollState({ rolling: true, rolls, winnerId: null });

      if (elapsed >= duration) {
        clearInterval(ticker);

        // resultado final: rola de novo até desempate
        let finalRolls;
        let maxVal;
        let winners;
        do {
          finalRolls = {};
          players.forEach(p => { finalRolls[p.id] = Math.floor(Math.random() * 20) + 1; });
          maxVal  = Math.max(...Object.values(finalRolls));
          winners = players.filter(p => finalRolls[p.id] === maxVal);
        } while (winners.length > 1);

        const winnerId = winners[0].id;
        setHighRollState({ rolling: false, rolls: finalRolls, winnerId });

        // limpa após 4s
        setTimeout(() => setHighRollState(null), 4000);
      }
    }, interval);
  }

  async function handleResetSession() {
    if (!activeSession) return;
    const session = await resetGameSession(activeSession.id);
    setActiveSession(session);
    setLifeHistory({});
    setSessionTimerSecs(0);
    await loadGameSessions();
  }

  async function handleFinishSession() {
    if (!activeSession) return;
    if (sessionTimerSecs > 0) {
      await updateSessionDuration(activeSession.id, sessionTimerSecs).catch(() => {});
    }
    const session = await finishGameSession(activeSession.id);
    setActiveSession(session);
    setShowGameSummary(true);
    stopTurnTimer();
    await loadGameSessions();
  }

  async function handleRestoreSession(sessionId) {
    const session = await restoreGameSession(sessionId);
    setActiveSession(session);
    setSessionView("play");
    setPlayerDisplayOrder(session.players.map(p => p.id));
    openLayoutModal(session);
    await loadGameSessions();
  }

  async function handleDeleteSession(sessionId) {
    if (!confirm("Excluir esta sessão?")) return;
    await deleteGameSession(sessionId);
    if (activeSession?.id === sessionId) {
      setActiveSession(null);
      setSessionView("list");
    }
    await loadGameSessions();
  }

  async function loadDeckCards(deckId) {
    const loadId = ++deckLoadIdRef.current;
    setDeckCardsLoading(true);
    try {
      const first = await listCards({ deckId, pageSize: 20, page: 1, sort: "name", order: "asc" });
      if (loadId !== deckLoadIdRef.current) return;
      setDeckCards(first.data ?? []);
      const totalPages = first.total_pages ?? 1;
      for (let p = 2; p <= totalPages; p++) {
        const page = await listCards({ deckId, pageSize: 20, page: p, sort: "name", order: "asc" });
        if (loadId !== deckLoadIdRef.current) return;
        setDeckCards(prev => [...prev, ...(page.data ?? [])]);
      }
    } finally {
      if (loadId === deckLoadIdRef.current) setDeckCardsLoading(false);
    }
  }

  async function loadUnassigned(pg = 1, q = "") {
    const result = await listCards({ deckId: 0, pageSize: 20, page: pg, q });
    setUnassignedCards(result.data ?? []);
    setUnassignedPage(result.page ?? 1);
    setUnassignedTotalPages(result.total_pages ?? 1);
    setUnassignedTotal(result.total ?? 0);
  }

  useEffect(() => { if (authReady && authUser) loadCards(); }, [authReady, authUser, sort, order, filterFoil, filterFullArt, filterRarity, filterDeck, filterColors, filterType, filterSubtype, filterCondition, filterLang, filterPrerelease, filterProxy, filterCommander, filterPriced]);
  useEffect(() => {
    fetch("https://economia.awesomeapi.com.br/json/last/USD-BRL")
      .then(r => r.json())
      .then(data => { const rate = parseFloat(data?.USDBRL?.bid); if (rate > 0) setUsdToBrl(rate); })
      .catch(() => {});
  }, []);
  useEffect(() => { if (authReady && authUser) loadDecks(); }, [authReady, authUser]);
  useEffect(() => {
    if (authReady && authUser) getSubtypes().then(setSubtypeOptions).catch(() => {});
  }, [authReady, authUser]);
  useEffect(() => { if (authReady && authUser) loadStorage(); }, [authReady, authUser]);
  useEffect(() => {
    if (authReady && authUser && !stats) {
      getCollectionStats().then(s => setStats(s)).catch(() => {});
    }
  }, [authReady, authUser]);
  useEffect(() => { if (authReady && authUser) loadBattles(); }, [authReady, authUser]);
  useEffect(() => {
    if (authReady && authUser && activeTab === "battles" && !battleStats) loadBattleStats();
  }, [authReady, authUser, activeTab]);

  useEffect(() => {
    if (!turnTimerActive || !turnStartTs) return;
    const interval = setInterval(() => {
      setTurnElapsed(Math.floor((Date.now() - turnStartTs) / 1000));
    }, 1000);
    return () => clearInterval(interval);
  }, [turnTimerActive, turnStartTs]);
  useEffect(() => { if (authReady && authUser) loadWishlist(); }, [authReady, authUser]);
  useEffect(() => { if (authReady && authUser) loadDeckWishList(); }, [authReady, authUser]);
  useEffect(() => { if (authReady && authUser) loadDeckWishAllCards(deckWishList); }, [deckWishList.length]);

  async function loadDeckWishList() {
    const data = await listWishlistDecks();
    setDeckWishList(data ?? []);
  }

  async function loadDeckWishAllCards(decks) {
    const allEntries = [];
    for (const deck of (decks ?? [])) {
      if (deck.acquired) continue;
      try {
        const cards = await listDeckWishCards(deck.id);
        for (const card of (cards ?? [])) {
          allEntries.push({ deck: { id: deck.id, name: deck.name, format: deck.format, colors: deck.colors }, card });
        }
      } catch (_) { /* ignore per-deck errors */ }
    }
    setDeckWishAllCards(allEntries);
  }

  async function loadProxies() {
    setProxyLoading(true);
    try {
      const data = await listProxyCards();
      setProxyCards(data ?? []);
    } finally {
      setProxyLoading(false);
    }
  }

  useEffect(() => {
    if (activeTab === "proxies") loadProxies();
  }, [activeTab]);

  // ── Dashboard de estatísticas ────────────────────────────────────────────
  const [statsData, setStatsData] = useState(null);
  const [dashBattles, setDashBattles] = useState(null);
  const [dashRecentCards, setDashRecentCards] = useState(null);
  const [dashGameChangers, setDashGameChangers] = useState(null);
  const [gcSyncing, setGcSyncing] = useState(false);
  const [battleStats, setBattleStats] = useState(null);
  const [battleStatsLoading, setBattleStatsLoading] = useState(false);
  const [statsDecks, setStatsDecks] = useState([]);
  const [dashLoading, setDashLoading] = useState(false);

  function loadGameChangers() {
    getGameChangers().then(r => setDashGameChangers(r)).catch(() => setDashGameChangers({ data: [], total: 0, synced_at: "" }));
  }

  async function handleGcSync() {
    setGcSyncing(true);
    await syncGameChangers();
    await loadGameChangers();
    setGcSyncing(false);
  }

  useEffect(() => {
    if ((activeTab === "dashboard" || activeTab === "stats") && !statsData) loadStats();
    if (activeTab === "dashboard" && !dashBattles) listBattles().then(b => setDashBattles((b||[]).slice(0,5))).catch(() => setDashBattles([]));
    if (activeTab === "dashboard" && !dashRecentCards) listCards({ page: 1, pageSize: 6, sort: "created_at", order: "desc" }).then(r => setDashRecentCards(r?.data ?? [])).catch(() => setDashRecentCards([]));
    if (activeTab === "dashboard" && !dashGameChangers) loadGameChangers();
    if (activeTab === "trade-gainers"     && !tradeGainers)     { setTradeLoading(true); getTradeGainers().then(setTradeGainers).catch(() => setTradeGainers([])).finally(() => setTradeLoading(false)); }
    if (activeTab === "trade-losers"      && !tradeLosers)      { setTradeLoading(true); getTradeLosers().then(setTradeLosers).catch(() => setTradeLosers([])).finally(() => setTradeLoading(false)); }
    if (activeTab === "trade-stable"      && !tradeStable)      { setTradeLoading(true); getTradeStable().then(setTradeStable).catch(() => setTradeStable([])).finally(() => setTradeLoading(false)); }
    if (activeTab === "trade-suggestions" && !tradeSuggestions) { setTradeLoading(true); getTradeSuggestions(tradeMinPrice).then(setTradeSuggestions).catch(() => setTradeSuggestions([])).finally(() => setTradeLoading(false)); }
    if (activeTab === "trade-history"     && !portfolioHistory) { setTradeLoading(true); getPortfolioHistory().then(setPortfolioHistory).catch(() => setPortfolioHistory([])).finally(() => setTradeLoading(false)); }
  }, [activeTab]);

  function handleTradeSort(field) {
    if (tradeSort === field) {
      setTradeSortOrder(o => o === "asc" ? "desc" : "asc");
    } else {
      setTradeSort(field);
      setTradeSortOrder("desc");
    }
  }

  async function openTradeHistory(card) {
    setActiveTab("trade-history");
    setTradeHistoryCard(card);
    setTradeHistoryData(null);
    setTradeHistoryLoading(true);
    try {
      const data = await getCardPriceHistory(card.card_id ?? card.id);
      setTradeHistoryData(data);
    } catch { setTradeHistoryData([]); }
    finally { setTradeHistoryLoading(false); }
  }

  async function loadStats() {
    setDashLoading(true);
    try {
      const [s, d] = await Promise.all([getCollectionStats(), listDecks()]);
      setStatsData(s);
      setStatsDecks(d ?? []);
    } finally {
      setDashLoading(false);
    }
  }

  useEffect(() => { if (authReady && authUser) loadGameSessions(); }, [authReady, authUser]);
  useEffect(() => {
    if (authReady && authUser) {
      getCardDuplicates().then(r => setDuplicateIds(new Set(r?.ids || []))).catch(() => {});
    }
  }, [authReady, authUser]);

  useEffect(() => {
    if (authReady && authUser) {
      getPriceSpikes(spikeThreshold).then(r => setPriceSpikes(r)).catch(() => {});
    }
  }, [authReady, authUser]);

  function reloadSpikes(threshold) {
    getPriceSpikes(threshold).then(r => { setPriceSpikes(r); setSpikeDismissed(false); }).catch(() => {});
  }

  useEffect(() => {
    function onFsChange() {
      const nativeFs = !!(document.fullscreenElement || document.webkitFullscreenElement);
      setIsFullscreen(nativeFs);
    }
    document.addEventListener("fullscreenchange", onFsChange);
    document.addEventListener("webkitfullscreenchange", onFsChange);
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
      document.removeEventListener("webkitfullscreenchange", onFsChange);
    };
  }, []);

  function toggleFullscreen() {
    const el = playPageRef.current;
    if (!el) return;

    const isNativeFs = !!(document.fullscreenElement || document.webkitFullscreenElement);
    const isCssFs = isFullscreen && !isNativeFs;

    if (isCssFs) {
      // Sai do modo CSS fullscreen
      setIsFullscreen(false);
      return;
    }
    if (isNativeFs) {
      // Sai do fullscreen nativo
      (document.exitFullscreen || document.webkitExitFullscreen)?.call(document);
      return;
    }

    // Tenta fullscreen nativo (desktop + Android Chrome)
    if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => setIsFullscreen(true));
    } else if (el.webkitRequestFullscreen) {
      el.webkitRequestFullscreen();
    } else {
      // iOS Safari e outros sem suporte — fallback CSS
      setIsFullscreen(true);
    }
  }

  // Timer da sessão
  useEffect(() => {
    if (sessionView === "play" && activeSession?.status === "active" && activeSession?.created_at) {
      const start = new Date(activeSession.created_at).getTime();
      function tick() { setSessionTimerSecs(Math.floor((Date.now() - start) / 1000)); }
      tick();
      sessionTimerRef.current = setInterval(tick, 1000);
      return () => clearInterval(sessionTimerRef.current);
    }
    clearInterval(sessionTimerRef.current);
    return () => clearInterval(sessionTimerRef.current);
  }, [sessionView, activeSession?.id, activeSession?.status]);

  // Wake Lock — mantém a tela ligada durante a partida
  useEffect(() => {
    async function lock() {
      try { if ('wakeLock' in navigator) wakeLockRef.current = await navigator.wakeLock.request('screen'); } catch {}
    }
    function release() {
      if (wakeLockRef.current) { wakeLockRef.current.release().catch(() => {}); wakeLockRef.current = null; }
    }
    if (sessionView === "play" && activeSession?.status === "active") lock(); else release();
    return release;
  }, [sessionView, activeSession?.status]);

  function changePlayLayout(mode) {
    setPlayLayout(mode);
    localStorage.setItem("playLayout", mode);
  }

  // Abre o modal de configuração de layout para uma sessão
  function openLayoutModal(session) {
    const n = session.players.length;
    const currentLayout = localStorage.getItem("playLayout") || "mesa";
    const currentOrder = (playerDisplayOrder.length === n && playerDisplayOrder.every(id => session.players.some(p => p.id === id)))
      ? playerDisplayOrder
      : session.players.map(p => p.id);
    setLayoutModalDraft({ layout: currentLayout, slots: [...currentOrder] });
    setShowLayoutModal(true);
  }

  function confirmLayout() {
    const { layout, slots } = layoutModalDraft;
    const usedIds = new Set(slots.filter(Boolean));
    const missing = (activeSession?.players || []).map(p => p.id).filter(id => !usedIds.has(id));
    let mi = 0;
    const finalSlots = slots.map(s => s || (missing[mi++] ?? null));
    setPlayLayout(layout);
    localStorage.setItem("playLayout", layout);
    setPlayerDisplayOrder(finalSlots.filter(Boolean));
    setShowLayoutModal(false);
  }

  // Retorna grupos de índices de slot para o preview do modal
  // Todos os layouts: linha de cima sempre virada (mesa universal)
  function getSlotGroups(layout, n) {
    if (n <= 1) return [{ indices: [0], flipped: false }];
    switch (layout) {
      case "mesa": {
        const h = Math.ceil(n / 2);
        return [
          { indices: Array.from({ length: h }, (_, i) => i), flipped: true },
          { indices: Array.from({ length: n - h }, (_, i) => h + i), flipped: false },
        ];
      }
      case "l-1x":
        return [
          { indices: [0], flipped: true },
          { indices: Array.from({ length: n - 1 }, (_, i) => 1 + i), flipped: false },
        ];
      case "l-x1":
        return [
          { indices: Array.from({ length: n - 1 }, (_, i) => i), flipped: true },
          { indices: [n - 1], flipped: false },
        ];
      case "l-1-1": {
        const h2 = Math.ceil(n / 2);
        return [
          { indices: Array.from({ length: h2 }, (_, i) => i), flipped: true },
          { indices: Array.from({ length: n - h2 }, (_, i) => h2 + i), flipped: false },
        ];
      }
      default:
        return [{ indices: Array.from({ length: n }, (_, i) => i), flipped: false }];
    }
  }

  useEffect(() => { if (authReady && authUser) loadTokensList(); }, [authReady, authUser]);
  useEffect(() => {
    if (authReady && authUser) listColorCombos().then(data => setAvailableColors(data ?? []));
  }, [authReady, authUser]);

  function handleSearchChange(e) {
    const q = e.target.value;
    setSearch(q);
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => {
      setPage(1);
      loadCards({ q, page: 1 });
    }, 350);
  }

  function handleSort(field) {
    if (field === sort) {
      if (order === "desc") {
        // já estava em desc → reset ao padrão
        setSort(DEFAULT_SORT);
        setOrder(DEFAULT_ORDER);
      } else {
        // estava em asc → inverte para desc
        setOrder("desc");
      }
    } else {
      setSort(field);
      setOrder(field === DEFAULT_SORT ? DEFAULT_ORDER : "asc");
    }
    setPage(1);
  }

  function resetSort() {
    setSort(DEFAULT_SORT);
    setOrder(DEFAULT_ORDER);
    setPage(1);
  }

  function handlePage(p) {
    setPage(p);
    loadCards({ page: p });
  }

  async function handleConfirmCreate() {
    if (!confirmCard) return;
    await createCard(confirmCard.formData);
    setConfirmCard(null);
    setQuickAddForm({ set_code: "", collection_number: "", language: "EN", foil: false, quantity: 1 });
    setPage(1);
    loadCards({ page: 1 });
  }

  async function handleQuickAdd(e) {
    e.preventDefault();
    const payload = { ...quickAddForm, quantity: Number(quickAddForm.quantity) };
    setQuickAddModal(false);
    setConfirmLoading(true);
    try {
      const preview = await previewCard(payload);
      const formData = preview.found && preview.card
        ? { ...payload, name: preview.card.printed_name || preview.card.name || "", type: preview.card.type || "" }
        : payload;
      setConfirmCard({ found: preview.found, card: preview.card ?? null, formData, origin: "quickAdd" });
    } catch {
      setConfirmCard({ found: false, card: null, formData: payload, origin: "quickAdd" });
    } finally {
      setConfirmLoading(false);
    }
  }

  // Valida e armazena os dados completos da carta em cache (batchValidation).
  // Essa é a ÚNICA chamada ao Scryfall por carta — o "Buscar todas" apenas lê esse cache.
  async function validateBatchEntry(entry) {
    const lang = entry.language || batchGlobal.language;
    const foil = entry.foil !== undefined ? entry.foil : batchGlobal.foil;
    const payload = {
      ...batchGlobal,
      deck_id: batchGlobal.deck_id || 0,
      set_code: entry.set_code,
      collection_number: entry.collection_number,
      language: lang,
      foil,
      quantity: 1,
    };
    setBatchValidation(prev => ({ ...prev, [entry.id]: { status: "loading", card: null, formData: payload } }));
    try {
      const preview = await previewCard(payload);
      setBatchValidation(prev => ({
        ...prev,
        [entry.id]: {
          status: preview.found ? "found" : "notfound",
          card: preview.card ?? null,
          formData: {
            ...payload,
            name: preview.card?.printed_name || preview.card?.name || `${entry.set_code} ${entry.collection_number}`,
          },
        },
      }));
    } catch {
      setBatchValidation(prev => ({
        ...prev,
        [entry.id]: {
          status: "notfound",
          card: null,
          formData: { ...payload, name: `${entry.set_code} ${entry.collection_number}` },
        },
      }));
    }
  }

  function batchAddEntry(e) {
    if (e) e.preventDefault();
    const s = batchInputSet.trim().toUpperCase();
    const n = batchInputNum.trim();
    if (!s || !n) return;
    const entry = { set_code: s, collection_number: n, id: Date.now() };
    setBatchEntries(prev => [...prev, entry]);
    setBatchInputSet(""); setBatchInputNum("");
    validateBatchEntry(entry);
  }

  function batchUpdateEntry(id, field, value) {
    setBatchEntries(prev => {
      const updated = prev.map(e => e.id === id ? { ...e, [field]: value } : e);
      // Só re-valida na Scryfall quando o idioma muda (foil/quantity não afetam a busca)
      if (field === "language") {
        const entry = updated.find(e => e.id === id);
        if (entry) setTimeout(() => validateBatchEntry(entry), 0);
      }
      return updated;
    });
  }

  function batchRemoveEntry(id) {
    setBatchEntries(prev => prev.filter(e => e.id !== id));
    setBatchValidation(prev => { const n = { ...prev }; delete n[id]; return n; });
  }

  // Callbacks estáveis para BatchEntryRow (não recriam a cada render do App)
  const handleBatchQtyChange = useMemo(() => (id, qty) =>
    setBatchEntries(prev => prev.map(x => x.id === id ? { ...x, quantity: qty } : x)), []);
  const handleBatchFoilToggle = useMemo(() => (id, val) =>
    batchUpdateEntry(id, "foil", val), []);
  const handleBatchLangChange = useMemo(() => (id, val) =>
    batchUpdateEntry(id, "language", val), []);

  function batchPasteLines(text) {
    const lines = text.split(/[\n,;]+/).map(l => l.trim()).filter(Boolean);
    const parsed = [];
    for (const line of lines) {
      const m = line.match(/^([A-Za-z0-9]{2,6})\s+(\S+)$/);
      if (m) parsed.push({ set_code: m[1].toUpperCase(), collection_number: m[2], id: Date.now() + Math.random() });
    }
    if (parsed.length) {
      setBatchEntries(prev => [...prev, ...parsed]);
      const lang = batchGlobal.language;
      parsed.forEach((entry, i) => setTimeout(() => validateBatchEntry(entry), i * 120));
    }
  }

  // Monta a confirmação a partir do cache em memória — zero requisições extras.
  // Se alguma entrada ainda estiver carregando, aguarda sua conclusão antes de prosseguir.
  function handleBatchSearch() {
    if (!batchEntries.length) return;
    setQuickAddModal(false);
    const results = batchEntries.map(entry => {
      const v = batchValidation[entry.id];
      // Aplica deck/foil atuais (podem ter mudado após a validação)
      const entryFoil = entry.foil !== undefined ? entry.foil : batchGlobal.foil;
      const entryQty  = entry.quantity || 1;
      const formData = v?.formData
        ? { ...v.formData, deck_id: batchGlobal.deck_id || 0, foil: entryFoil, quantity: entryQty }
        : { set_code: entry.set_code, collection_number: entry.collection_number, language: entry.language || batchGlobal.language, deck_id: batchGlobal.deck_id || 0, foil: entryFoil, quantity: entryQty, name: `${entry.set_code} ${entry.collection_number}` };
      return {
        entry,
        found: v?.status === "found",
        card: v?.card ?? null,
        formData,
        selected: true,
      };
    });
    setBatchConfirm(results);
  }

  async function handleBatchCreate() {
    if (!batchConfirm) return;
    setBatchCreating(true);
    const toCreate = batchConfirm.filter(r => r.selected);
    // allSettled: cada carta é cadastrada independentemente — uma falha não cancela as demais
    const settled = await Promise.allSettled(toCreate.map(r => createCard(r.formData)));
    const failed = toCreate.filter((_, i) => settled[i].status === "rejected");
    setPage(1);
    loadCards({ page: 1 });
    if (failed.length === 0) {
      setBatchConfirm(null);
      setBatchEntries([]);
      setBatchGlobal({ language: "EN", deck_id: 0, foil: false });
      setBatchValidation({});
    } else {
      // Mantém só as que falharam para nova tentativa
      const failedIds = new Set(failed.map(r => r.entry.id));
      setBatchConfirm(prev => prev.filter(r => failedIds.has(r.entry.id)));
    }
    setBatchCreating(false);
  }

  async function handleDetails(id) {
    setDetailFromDeck(false);
    setLoadingDetail(true);
    setSelectedCard(null);
    setPriceHistory([]);
    setModalFlipped(false);
    try {
      const [data, history] = await Promise.all([getCard(id), getPriceHistory(id)]);
      setSelectedCard(data);
      setPriceHistory(history ?? []);
    } finally {
      setLoadingDetail(false);
    }
  }

  async function handleDeckDetails(id) {
    setDetailFromDeck(true);
    setLoadingDetail(true);
    setSelectedCard(null);
    setPriceHistory([]);
    setModalFlipped(false);
    try {
      const [data, history] = await Promise.all([getCard(id), getPriceHistory(id)]);
      setSelectedCard(data);
      setPriceHistory(history ?? []);
    } finally {
      setLoadingDetail(false);
    }
  }

  async function handleDelete(id) {
    await deleteCard(id);
    setSelectedCard(null);
    loadCards();
  }

  // ── Multi-select ──────────────────────────────────────────────────────────
  function handleCardSelect(cardId, index, e) {
    e.stopPropagation();
    setSelectedCards(prev => {
      const next = new Set(prev);
      if (e.shiftKey && lastSelectedIdx >= 0) {
        const lo = Math.min(index, lastSelectedIdx);
        const hi = Math.max(index, lastSelectedIdx);
        cards.slice(lo, hi + 1).forEach(c => next.add(c.id));
      } else {
        if (next.has(cardId)) next.delete(cardId); else next.add(cardId);
      }
      return next;
    });
    setLastSelectedIdx(index);
  }

  function exitSelectMode() {
    setSelectMode(false);
    setSelectedCards(new Set());
    setLastSelectedIdx(-1);
  }

  async function handleBulkDelete() {
    if (!window.confirm(`Deletar ${selectedCards.size} cartas selecionadas?`)) return;
    const ids = [...selectedCards];
    setBulkProgress({ done: 0, total: ids.length, action: 'delete' });
    for (let i = 0; i < ids.length; i++) {
      await deleteCard(ids[i]).catch(() => {});
      setBulkProgress({ done: i + 1, total: ids.length, action: 'delete' });
    }
    setBulkProgress(null);
    exitSelectMode();
    loadCards();
    getCardDuplicates().then(r => setDuplicateIds(new Set(r?.ids || []))).catch(() => {});
  }

  async function handleBulkMoveToDeck(deckId) {
    const ids = [...selectedCards];
    setBulkDeckModal(false);
    setBulkProgress({ done: 0, total: ids.length, action: 'move' });
    for (let i = 0; i < ids.length; i++) {
      await assignCardToDeck(ids[i], deckId).catch(() => {});
      setBulkProgress({ done: i + 1, total: ids.length, action: 'move' });
    }
    setBulkProgress(null);
    exitSelectMode();
    loadCards();
  }

  function handleBulkExport() {
    const sel = cards.filter(c => selectedCards.has(c.id));
    const header = ['ID','Nome','Set','Nº','Raridade','Cor','Foil','Qtd','Preço USD','Condição'];
    const rows = sel.map(c => [c.id, c.name, c.set_code, c.collection_number, c.rarity, c.color, c.foil?'Sim':'Não', c.quantity, c.price_usd||'', c.condition].map(v => `"${String(v||'').replace(/"/g,'""')}"`).join(','));
    const csv = [header.join(','), ...rows].join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], {type:'text/csv'}));
    a.download = 'selecao_cartas.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  }

  // Deck atualmente filtrado (para exibir badge de pré-con alterado)
  const activeDeck = filterDeck !== "" ? decks.find(d => String(d.id) === String(filterDeck)) : null;
  const isPreconModifiedDeck = activeDeck?.deck_origin === "precon_modified";

  // Listagem de decks filtrada e paginada (client-side)
  const filteredDecks = decks.filter(d => {
    if (deckListSearch) {
      const q = deckListSearch.toLowerCase();
      if (!d.name.toLowerCase().includes(q) && !(d.description || "").toLowerCase().includes(q)) return false;
    }
    if (deckListFilterOrigin && d.deck_origin !== deckListFilterOrigin) return false;
    if (deckListFilterCommander === "1" && !d.commander) return false;
    if (deckListFilterCommander === "0" && d.commander) return false;
    if (deckListFilterColor) {
      const deckColors = (d.colors || "").split(",").map(c => c.trim().toUpperCase()).filter(Boolean);
      if (!deckColors.includes(deckListFilterColor.toUpperCase())) return false;
    }
    return true;
  });
  const deckListTotalPages = Math.max(1, Math.ceil(filteredDecks.length / DECK_LIST_PAGE_SIZE));
  const pagedDecks = filteredDecks.slice((deckListPage - 1) * DECK_LIST_PAGE_SIZE, deckListPage * DECK_LIST_PAGE_SIZE);

  // ── Saved filters ─────────────────────────────────────────────────────────
  const hasActiveFilters = filterDeck !== "" || filterFoil !== "" || filterRarity !== "" || filterColors !== "" || filterType !== "" || filterSubtype !== "" || filterCondition !== "" || filterFullArt || search !== "" || filterLang !== "" || filterPrerelease !== "" || filterProxy !== "" || filterCommander !== "" || filterPriced !== "";

  function getCurrentFilter() {
    return { name: saveFilterName, q: search, filterDeck, filterFoil, filterFullArt, filterRarity, filterColors, filterType, filterSubtype, filterCondition, filterLang, filterPrerelease, filterProxy, filterCommander, filterPriced, sort, order };
  }

  function applySavedFilter(f) {
    if (f.q !== undefined) setSearch(f.q);
    if (f.filterDeck !== undefined) setFilterDeck(f.filterDeck);
    if (f.filterFoil !== undefined) setFilterFoil(f.filterFoil);
    if (f.filterFullArt !== undefined) setFilterFullArt(f.filterFullArt);
    if (f.filterRarity !== undefined) setFilterRarity(f.filterRarity);
    if (f.filterColors !== undefined) setFilterColors(f.filterColors);
    if (f.filterType !== undefined) setFilterType(f.filterType);
    if (f.filterSubtype !== undefined) setFilterSubtype(f.filterSubtype);
    if (f.filterCondition !== undefined) setFilterCondition(f.filterCondition);
    if (f.filterLang !== undefined) setFilterLang(f.filterLang);
    if (f.filterPrerelease !== undefined) setFilterPrerelease(f.filterPrerelease);
    if (f.filterProxy !== undefined) setFilterProxy(f.filterProxy);
    if (f.filterCommander !== undefined) setFilterCommander(f.filterCommander);
    if (f.filterPriced !== undefined) setFilterPriced(f.filterPriced);
    if (f.sort !== undefined) setSort(f.sort);
    if (f.order !== undefined) setOrder(f.order);
    setPage(1);
  }

  function saveCurrentFilter() {
    if (!saveFilterName.trim()) return;
    const f = { ...getCurrentFilter(), name: saveFilterName.trim() };
    const updated = [...savedFilters, f];
    setSavedFilters(updated);
    try { localStorage.setItem("magic_saved_filters", JSON.stringify(updated)); } catch {}
    setSaveFilterName("");
    setShowSaveFilter(false);
  }

  function deleteSavedFilter(idx) {
    const updated = savedFilters.filter((_, i) => i !== idx);
    setSavedFilters(updated);
    try { localStorage.setItem("magic_saved_filters", JSON.stringify(updated)); } catch {}
  }

  async function handleQuantityChange(cardId, delta) {
    const card = cards.find((c) => c.id === cardId);
    if (!card) return;
    const newQty = Math.max(1, (card.quantity || 1) + delta);
    if (newQty === card.quantity) return;
    // Atualização otimista
    setCards((prev) => prev.map((c) => c.id === cardId ? { ...c, quantity: newQty } : c));
    setTotalQuantity((prev) => prev + (newQty - card.quantity));
    try {
      await updateCardQuantity(cardId, newQty);
    } catch {
      // Reverte em caso de erro
      setCards((prev) => prev.map((c) => c.id === cardId ? { ...c, quantity: card.quantity } : c));
      setTotalQuantity((prev) => prev - (newQty - card.quantity));
    }
  }

  function handleEditStart() {
    const c = selectedCard.local;
    setEditForm({
      name: c.name, color: colorToWUBRGCodes(c), type: c.type, subtitle: c.subtitle,
      collection_number: c.collection_number, rarity: c.rarity, set_code: c.set_code,
      language: c.language, year: c.year, artist: c.artist,
      foil: c.foil, full_art: c.full_art || false, prerelease: c.prerelease, commander: c.commander, proxy: c.proxy || false, precon_original: c.precon_original !== false, deck_id: c.deck_id ?? 0, quantity: c.quantity, condition: c.condition || "near_mint", notes: c.notes, storage_id: c.storage_id ?? 0,
    });
    setEditMode(true);
  }

  async function handleEditSave() {
    const colorArr = editForm.color.split(",").filter(Boolean);
    await updateCard(selectedCard.local.id, { ...editForm, year: Number(editForm.year) || 0, quantity: Number(editForm.quantity) || 1, propagate, colors: JSON.stringify(colorArr) });
    setEditMode(false);
    loadCards();
    handleDetails(selectedCard.local.id);
  }

  const EXPORT_HEADERS = ["name","color","type","subtitle","collection_number","rarity","set_code","language","year","artist","foil","quantity","condition","notes","commander","deck"];

  function cardToRow(c) {
    const deckName = c.deck_id > 0 ? (decks.find(d => d.id === c.deck_id)?.name ?? "") : "";
    return [c.name, c.color, c.type, c.subtitle, c.collection_number, c.rarity,
            c.set_code, c.language, c.year, c.artist,
            c.foil ? "sim" : "nao", c.quantity, c.condition, c.notes,
            c.commander ? "sim" : "nao", deckName];
  }

  function setDeckListFilter(key, value) {
    if (key === "search") setDeckListSearch(value);
    else if (key === "origin") setDeckListFilterOrigin(value);
    else if (key === "commander") setDeckListFilterCommander(value);
    else if (key === "color") setDeckListFilterColor(value);
    setDeckListPage(1);
  }

  async function handleDeckCreate(e) {
    e.preventDefault();
    await createDeck(deckForm);
    setDeckForm({ name: "", description: "", commander: false, colors: "", set_code: "", theme_color: "", deck_origin: "custom" });
    loadDecks();
  }

  async function handleDeckDelete(id) {
    await deleteDeck(id);
    loadDecks();
  }

  async function handleDeckUpdate(e) {
    e.preventDefault();
    await updateDeck(editDeckModal.id, {
      name: editDeckModal.name,
      description: editDeckModal.description || "",
      commander: editDeckModal.commander || false,
      colors: editDeckModal.colors || "",
      set_code: editDeckModal.set_code || "",
      theme_color: editDeckModal.theme_color || "",
      deckbox_color: editDeckModal.deckbox_color || "",
      deck_origin: editDeckModal.deck_origin || "custom",
    });
    setEditDeckModal(null);
    loadDecks();
  }

  async function handleValidateDeck(id) {
    setDeckValidating(true);
    setDeckValidation(null);
    try {
      const result = await validateDeck(id);
      setDeckValidation(result);
    } catch {
      setDeckValidation({ error: true });
    } finally {
      setDeckValidating(false);
    }
  }

  async function handleManageDeck(deck) {
    setManagingDeck(deck);
    setDeckSearch("");
    setDeckInnerTab("cards");
    setDeckValidation(null);
    setUnassignedPage(1);
    setDeckTypeFilter("");
    setDeckColorFilter("");
    setDeckSetFilter("");
    setDeckNameSearch("");
    setDeckNameInput("");
    setDeckOnlyAdded(false);
    setDeckPage(1);
    await Promise.all([loadDeckCards(deck.id), loadUnassigned(1, "")]);
    if (deck.set_code && !deck.icon_uri) {
      const result = await fetchDeckIcon(deck.id);
      if (result?.icon_uri) {
        setManagingDeck((prev) => ({ ...prev, icon_uri: result.icon_uri }));
        loadDecks();
      }
    }
  }

  async function handleRefreshImages() {
    setPriceRefreshing(true);
    setPriceRefreshResult(null);
    try {
      const result = await refreshImages();
      setPriceRefreshResult({ ...result, _type: "images" });
      loadCards({ page: 1 });
    } catch (e) {
      setPriceRefreshResult({ error: e.message });
    } finally {
      setPriceRefreshing(false);
    }
  }

  async function handleRefreshPrices() {
    setPriceRefreshing(true);
    setPriceRefreshResult(null);
    try {
      const result = await refreshPrices();
      setPriceRefreshResult(result);
      setStats(null);
      loadCards({ page: 1 });
    } catch (e) {
      setPriceRefreshResult({ error: e.message });
    } finally {
      setPriceRefreshing(false);
    }
  }

  async function handleRefreshMissingPrices() {
    setPriceRefreshing(true);
    setPriceRefreshResult(null);
    try {
      const result = await refreshPrices({ emptyOnly: true });
      setPriceRefreshResult({ ...result, _type: "missing" });
      setStats(null);
      loadCards({ page: 1 });
    } catch (e) {
      setPriceRefreshResult({ error: e.message });
    } finally {
      setPriceRefreshing(false);
    }
  }

  async function handleOpenStats() {
    setStatsOpen((prev) => {
      if (!prev && !stats) {
        setStatsLoading(true);
        getCollectionStats().then((s) => { setStats(s); setStatsLoading(false); });
      }
      return !prev;
    });
  }

  function handleSuggestDecks() {
    setDeckBuilderModal(true);
    setDeckBuilderStep("config");
    setDeckBuilderResult(null);
    setDeckBuilderConfig(EMPTY_DECK_CONFIG);
  }

  async function handleRunDeckBuilder() {
    setDeckBuilderStep("loading");
    setDeckBuilderLoading(true);
    setDeckBuilderResult(null);
    try {
      const result = await suggestDecks(deckBuilderConfig);
      setDeckBuilderResult(result);
      setDeckBuilderStep("result");
    } catch (e) {
      setDeckBuilderResult({ error: e.message });
      setDeckBuilderStep("result");
    } finally {
      setDeckBuilderLoading(false);
    }
  }

  async function handleRevaluateDeck() {
    setDeckBuilderStep("loading");
    setDeckBuilderLoading(true);
    setDeckBuilderResult(null);
    try {
      const result = await suggestDecks({ ...deckBuilderConfig, revaluate: true });
      setDeckBuilderResult(result);
      setDeckBuilderStep("result");
    } catch (e) {
      setDeckBuilderResult({ error: e.message });
      setDeckBuilderStep("result");
    } finally {
      setDeckBuilderLoading(false);
    }
  }

  async function handleApproveDeck() {
    if (!deckBuilderResult?.deck_list) return;
    setDeckBuilderApproving(true);
    try {
      await importDeckList({
        deck_name: deckBuilderResult.deck_name || "Deck IA",
        deck_list: deckBuilderResult.deck_list,
        colors: deckBuilderResult.deck_colors || "",
        commander: deckBuilderResult.deck_commander || false,
        description: deckBuilderResult.deck_description || "",
        language: "EN",
        set_code: "",
        theme_color: "",
      });
      setDeckBuilderModal(false);
      setActiveTab("decks");
      await loadDecks();
    } catch (e) {
      alert("Erro ao criar deck: " + e.message);
    } finally {
      setDeckBuilderApproving(false);
    }
  }

  async function handleEvaluate() {
    setEvaluating(true);
    try {
      const result = await evaluateDeck(managingDeck.id);
      setManagingDeck((prev) => ({ ...prev, evaluation: result.evaluation, evaluated_at: result.evaluated_at }));
      setDecks((prev) => prev.map((d) => d.id === managingDeck.id ? { ...d, evaluation: result.evaluation, evaluated_at: result.evaluated_at } : d));
    } catch (e) {
      alert("Erro ao gerar avaliação: " + e.message);
    } finally {
      setEvaluating(false);
    }
  }

  async function handleAnalyzeDeck() {
    setAnalyzeStep("loading");
    setAnalyzeError("");
    setAnalyzeResult(null);
    try {
      const result = await analyzeCollectionDeck(analyzeConfig);
      if (result.error_ia) {
        setAnalyzeError(result.error_ia);
        setAnalyzeStep("config");
        return;
      }
      setAnalyzeResult(result);
      setAnalyzeInnerTab("selected");
      setAnalyzeStep("result");
    } catch (e) {
      setAnalyzeError(e.message || "Erro ao analisar coleção");
      setAnalyzeStep("config");
    }
  }

  async function handleAssignCard(cardId) {
    await assignCardToDeck(cardId, managingDeck.id);
    await Promise.all([loadDeckCards(managingDeck.id), loadUnassigned(unassignedPage, deckSearch)]);
    loadDecks();
  }

  async function handleUnassignCard(cardId) {
    await assignCardToDeck(cardId, 0);
    await Promise.all([loadDeckCards(managingDeck.id), loadUnassigned(unassignedPage, deckSearch)]);
    loadDecks();
  }

  async function handleToggleCommander(card) {
    await setCardCommander(card.id, !card.commander);
    setDeckCards(prev => prev.map(c => c.id === card.id ? { ...c, commander: !card.commander } : c));
  }

  async function handleExportCSV() {
    const data = await exportCards();
    const escape = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = [EXPORT_HEADERS.join(","), ...data.map((c) => cardToRow(c).map(escape).join(","))];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "colecao.csv"; a.click();
    URL.revokeObjectURL(url);
  }

  async function handleExportCardsPDF() {
    setPdfExporting(true);
    try {
      const allCards = [];
      let page = 1;
      while (true) {
        const result = await listCards({
          q: search, page, pageSize: 500,
          sort, order,
          foilOnly: filterFoil, fullArtOnly: filterFullArt,
          rarity: filterRarity,
          deckId: filterDeck !== "" ? filterDeck : undefined,
          colors: filterColors, type: filterType, conditionFilter: filterCondition,
          lang: filterLang, prerelease: filterPrerelease, proxy: filterProxy,
          commanderFilter: filterCommander, priced: filterPriced,
        });
        const batch = result.data ?? [];
        if (batch.length === 0) break;
        allCards.push(...batch);
        if (allCards.length >= (result.total ?? 0)) break;
        page++;
      }

      if (allCards.length === 0) {
        alert("Nenhuma carta encontrada com os filtros atuais.");
        return;
      }

      const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
      const totalQty = allCards.reduce((s, c) => s + (c.quantity || 1), 0);

      const cells = allCards.map(card => {
        const loc = card.storage_id > 0 ? storageLocations.find(s => s.id === card.storage_id) : null;
        return `<div class="card-cell">
          ${card.image_url
            ? `<img src="${esc(card.image_url)}" alt="${esc(card.name)}" />`
            : `<div class="no-img">${esc(card.name)}<br/><small>${esc(card.set_code)} #${esc(card.collection_number)}</small></div>`
          }
          <div class="card-info">
            <span class="card-name" title="${esc(card.name)}">${esc(card.name)}</span>
            <span class="card-badges">
              <span class="card-qty">${card.quantity}×</span>
              ${card.price_usd > 0 ? `<span class="card-price">$${Number(card.price_usd).toFixed(2)}</span>` : ''}
              ${card.foil ? '<span class="card-foil">✦ Foil</span>' : ''}
              ${loc ? `<span class="card-storage">📦 ${esc(loc.name)}</span>` : ''}
            </span>
          </div>
        </div>`;
      }).join("");

      const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <title>Coleção MTG</title>
  <style>
    @page { size: A4 portrait; margin: 10mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: Arial, Helvetica, sans-serif; background: #fff; color: #111; }
    header { font-size: 8pt; color: #555; margin-bottom: 4mm; padding-bottom: 2mm; border-bottom: 0.4mm solid #ccc; display: flex; justify-content: space-between; align-items: baseline; }
    header strong { color: #111; font-size: 9pt; }
    .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3mm; }
    .card-cell { break-inside: avoid; border: 0.3mm solid #ccc; border-radius: 2mm; overflow: hidden; }
    .card-cell img { width: 100%; display: block; }
    .no-img { width: 100%; aspect-ratio: 63/88; background: #eee; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 3mm; text-align: center; font-size: 8pt; color: #666; gap: 2mm; }
    .card-info { padding: 1.5mm 2mm; background: #f5f5f5; border-top: 0.3mm solid #ddd; display: flex; align-items: flex-start; justify-content: space-between; gap: 2mm; }
    .card-name { font-size: 7pt; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; min-width: 0; color: #111; }
    .card-badges { display: flex; flex-direction: column; align-items: flex-end; gap: 0.8mm; flex-shrink: 0; }
    .card-qty { font-size: 7.5pt; font-weight: 700; color: #222; }
    .card-price { font-size: 6.5pt; color: #2e7d32; font-weight: 600; }
    .card-foil { font-size: 6.5pt; font-weight: 600; color: #9a6e00; }
    .card-storage { font-size: 6pt; color: #666; }
  </style>
</head>
<body>
  <header>
    <span>Magic: The Gathering — Coleção</span>
    <strong>${allCards.length} cartas · ${totalQty} cópias · ${new Date().toLocaleDateString("pt-BR")}</strong>
  </header>
  <div class="grid">${cells}</div>
  <script>
    (function(){
      var imgs=document.querySelectorAll("img"),n=imgs.length,done=0;
      function tryPrint(){if(++done>=n)window.print();}
      if(n===0){window.print();return;}
      imgs.forEach(function(img){
        if(img.complete&&img.naturalWidth>0)tryPrint();
        else{img.addEventListener("load",tryPrint);img.addEventListener("error",tryPrint);}
      });
    })();
  </script>
</body>
</html>`;

      // Blob URL evita bloqueio de popup — abre a página HTML para print
      const blob = new Blob([html], { type: "text/html;charset=utf-8" });
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
    } catch (e) {
      alert("Erro ao gerar PDF: " + e.message);
    } finally {
      setPdfExporting(false);
    }
  }

  async function handleExportListPDF() {
    setPdfExporting(true);
    try {
      // Carrega jsPDF + autotable dinamicamente do CDN
      await loadScript("https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js");
      await loadScript("https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.4/jspdf.plugin.autotable.min.js");

      const { jsPDF } = window.jspdf;
      const allCards = [];
      let page = 1;
      while (true) {
        const result = await listCards({ q: search, page, pageSize: 500, sort, order, foilOnly: filterFoil, fullArtOnly: filterFullArt, rarity: filterRarity, deckId: filterDeck !== "" ? filterDeck : undefined, colors: filterColors, type: filterType, conditionFilter: filterCondition });
        const batch = result.data ?? [];
        if (batch.length === 0) break;
        allCards.push(...batch);
        if (allCards.length >= (result.total ?? 0)) break;
        page++;
      }
      if (allCards.length === 0) { alert("Nenhuma carta encontrada."); return; }

      const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
      const totalQty = allCards.reduce((s, c) => s + (c.quantity || 1), 0);
      const totalValue = allCards.reduce((s, c) => s + (c.price_usd || 0) * (c.quantity || 1), 0);

      doc.setFontSize(13);
      doc.setTextColor(60, 40, 10);
      doc.text("Magic Collector — Lista da Coleção", 14, 14);
      doc.setFontSize(8);
      doc.setTextColor(100);
      doc.text(`${allCards.length} cartas · ${totalQty} cópias · Valor: US$ ${totalValue.toFixed(2)} · ${new Date().toLocaleDateString("pt-BR")}`, 14, 20);

      const rarityLabel = { M: "Mítica", R: "Rara", U: "Incomum", C: "Comum", L: "Terreno", T: "Token" };
      const rows = allCards.map(c => {
        const loc = c.storage_id > 0 ? storageLocations.find(s => s.id === c.storage_id) : null;
        const stale = isPriceStale(c);
        return [
          c.name,
          (c.set_code || "—").toUpperCase(),
          c.collection_number || "—",
          rarityLabel[c.rarity] || c.rarity || "—",
          c.quantity,
          c.price_usd > 0 ? `$${c.price_usd.toFixed(2)}${stale ? " ⏰" : ""}` : "—",
          c.foil ? "✦" : "",
          loc ? loc.name : "—",
        ];
      });

      doc.autoTable({
        startY: 24,
        head: [["Nome", "Set", "Nº", "Raridade", "Qtd", "Preço USD", "Foil", "Local"]],
        body: rows,
        theme: "grid",
        styles: { fontSize: 7.5, cellPadding: 1.5 },
        headStyles: { fillColor: [60, 40, 10], textColor: 240, fontStyle: "bold" },
        columnStyles: {
          0: { cellWidth: 80 },
          1: { cellWidth: 14, halign: "center" },
          2: { cellWidth: 12, halign: "center" },
          3: { cellWidth: 20 },
          4: { cellWidth: 10, halign: "center" },
          5: { cellWidth: 24, halign: "right" },
          6: { cellWidth: 10, halign: "center" },
          7: { cellWidth: "auto" },
        },
        didDrawPage: (data) => {
          const pg = doc.internal.getNumberOfPages();
          doc.setFontSize(7);
          doc.setTextColor(150);
          doc.text(`Pág. ${data.pageNumber}/${pg}`, data.settings.margin.left, doc.internal.pageSize.height - 5);
        },
      });

      doc.save(`colecao-lista-${new Date().toISOString().slice(0, 10)}.pdf`);
    } catch (e) {
      alert("Erro ao gerar Lista PDF: " + e.message);
    } finally {
      setPdfExporting(false);
    }
  }

  async function handleExportXLSX() {
    const data = await exportCards();
    const rows = data.map(cardToRow);
    const ws = XLSX.utils.aoa_to_sheet([EXPORT_HEADERS, ...rows]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Coleção");
    XLSX.writeFile(wb, "colecao.xlsx");
  }

  const DECK_EXPORT_HEADERS = [
    "nome", "tipo", "subtitulo", "mana_cost", "cores", "cor_display",
    "raridade", "set", "numero", "idioma", "ano", "artista",
    "foil", "prerelease", "full_art", "commander", "quantidade",
    "condicao", "notas", "preco_usd",
  ];

  function deckCardToRow(c) {
    return [
      c.name, c.type, c.subtitle, c.mana_cost, c.colors, c.color,
      c.rarity, c.set_code, c.collection_number, c.language, c.year, c.artist,
      c.foil ? "sim" : "nao",
      c.prerelease ? "sim" : "nao",
      c.full_art ? "sim" : "nao",
      c.commander ? "sim" : "nao",
      c.quantity, c.condition, c.notes,
      c.price_usd ?? 0,
    ];
  }

  function handleExportDeckCSV() {
    const escape = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = [DECK_EXPORT_HEADERS.join(","), ...deckCards.map((c) => deckCardToRow(c).map(escape).join(","))];
    const blob = new Blob(["﻿" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `deck-${(managingDeck?.name || "deck").replace(/\s+/g, "_")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleExportDeckXLSX() {
    const rows = deckCards.map(deckCardToRow);
    const ws = XLSX.utils.aoa_to_sheet([DECK_EXPORT_HEADERS, ...rows]);

    // Larguras automáticas por coluna
    ws["!cols"] = DECK_EXPORT_HEADERS.map((h, i) => {
      const maxLen = Math.max(h.length, ...rows.map(r => String(r[i] ?? "").length));
      return { wch: Math.min(maxLen + 2, 40) };
    });

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, managingDeck?.name?.slice(0, 31) || "Deck");
    XLSX.writeFile(wb, `deck-${(managingDeck?.name || "deck").replace(/\s+/g, "_")}.xlsx`);
  }

  async function handleCopyEDHPlay() {
    const text = deckCards
      .map(c => `${c.quantity || 1} ${c.name}`)
      .join("\n");
    await navigator.clipboard.writeText(text);
    setEdhplayCopied(true);
    setTimeout(() => setEdhplayCopied(false), 1800);
  }

  async function handleImportList(e) {
    e.preventDefault();
    setListLoading(true);
    setListError("");
    setListResult(null);
    try {
      const result = await importDeckList(listForm);
      setListResult(result);
      await loadDecks();
    } catch (err) {
      setListError(err.message);
    } finally {
      setListLoading(false);
    }
  }

  async function handleImportPrecon(e) {
    e.preventDefault();
    setImportLoading(true);
    setImportError("");
    setImportResult(null);
    try {
      const result = await importPrecon(importForm);
      setImportResult(result);
      await loadDecks();
    } catch (err) {
      setImportError(err.message);
    } finally {
      setImportLoading(false);
    }
  }

  const orderIcon = (f) => {
    if (sort !== f) return null;
    return order === "asc" ? " ↑" : " ↓";
  };

  const deckTotalQuantity = deckCards.reduce((sum, c) => sum + (c.quantity || 1), 0);
  const isDeckManagingPreconMod = managingDeck?.deck_origin === "precon_modified";
  const deckAddedCount = isDeckManagingPreconMod ? deckCards.filter(c => !c.precon_original).length : 0;

  // Verifica se a carta bate com o filtro de tipo do deck (mesma lógica do backend)
  function deckMatchesTypeFilter(type, filterValue) {
    if (!filterValue) return true;
    const t = type || "";
    if (filterValue === "Nonbasic Land") return t.includes("Land") && !t.includes("Basic");
    return t.includes(filterValue);
  }

  // Contagem por VALOR de filtro (mesmo conjunto que a coleção)
  const DECK_TYPE_FILTER_VALUES = [
    "Creature","Instant","Sorcery","Enchantment","Artifact","Land","Planeswalker","Battle",
    "Legendary Creature","Artifact Creature","Enchantment Creature",
    "Legendary Artifact","Equipment","Vehicle",
    "Legendary Enchantment","Legendary Planeswalker",
    "Basic Land","Nonbasic Land","Legendary Land","Artifact Land",
    "Legendary","Token",
  ];
  const { _deckTypeFilterCounts, deckColorCounts, deckSetCounts } = useMemo(() => {
    const typeCounts = {};
    for (const v of DECK_TYPE_FILTER_VALUES) typeCounts[v] = 0;
    const colorCounts = {};
    const setCounts = {};
    for (const c of deckCards) {
      const qty = c.quantity || 1;
      for (const v of DECK_TYPE_FILTER_VALUES) {
        if (deckMatchesTypeFilter(c.type, v)) typeCounts[v] += qty;
      }
      try {
        const cols = JSON.parse(c.colors || "[]");
        if (cols.length === 0) { colorCounts["C"] = (colorCounts["C"] || 0) + qty; }
        else { for (const col of cols) colorCounts[col] = (colorCounts[col] || 0) + qty; }
      } catch {}
      const sc = (c.set_code || "").toUpperCase();
      if (sc) setCounts[sc] = (setCounts[sc] || 0) + qty;
    }
    const DECK_COLOR_ORDER = ["W","U","B","R","G","C"];
    return {
      _deckTypeFilterCounts: typeCounts,
      deckColorCounts: DECK_COLOR_ORDER.filter(col => colorCounts[col]).map(col => ({ code: col, count: colorCounts[col] })),
      deckSetCounts: Object.entries(setCounts).sort(([,a],[,b]) => b - a).map(([set, count]) => ({ set, count })),
    };
  }, [deckCards]);

  // Anomalias do deck
  const BASIC_LAND_NAMES = new Set(["Plains","Island","Swamp","Mountain","Forest","Wastes",
    "Snow-Covered Plains","Snow-Covered Island","Snow-Covered Swamp",
    "Snow-Covered Mountain","Snow-Covered Forest"]);
  const deckAnomalies = useMemo(() => {
    const anomalies = [];
    const total = deckCards.reduce((s, c) => s + (c.quantity || 1), 0);
    if (total > 100) {
      anomalies.push({ icon: "🃏", label: `${total} cartas no deck`, detail: "Formato Commander permite no máximo 100 cartas." });
    }
    for (const c of deckCards) {
      if (!BASIC_LAND_NAMES.has(c.name) && (c.quantity || 1) > 1) {
        anomalies.push({ icon: "📋", label: `"${c.name}" tem ${c.quantity} cópias`, detail: "Regra singleton: apenas 1 cópia de cada carta não-terreno básico." });
      }
    }
    if (managingDeck?.commander && managingDeck.colors) {
      const allowed = new Set(managingDeck.colors.split(",").map(x => x.trim()).filter(Boolean));
      for (const c of deckCards) {
        if (c.commander) continue;
        try {
          const cardColors = JSON.parse(c.colors || "[]");
          const outside = cardColors.filter(col => col !== "C" && !allowed.has(col));
          if (outside.length > 0) {
            anomalies.push({
              icon: "🎨",
              label: `"${c.name}" tem cor fora da identidade`,
              detail: `Cor(es) ${outside.join(", ")} não pertencem à identidade do deck (${managingDeck.colors}).`,
            });
          }
        } catch {}
      }
    }
    return anomalies;
  }, [deckCards, managingDeck]);

  // Comandantes sobem para o topo da lista
  const deckCardsSorted = useMemo(() =>
    [...deckCards].sort((a, b) => (b.commander ? 1 : 0) - (a.commander ? 1 : 0)),
    [deckCards]
  );

  const filteredDeckCards = useMemo(() => deckCardsSorted.filter(c => {
    if (deckNameSearch && !(c.name || "").toLowerCase().includes(deckNameSearch.toLowerCase())) return false;
    if (deckTypeFilter && !deckMatchesTypeFilter(c.type, deckTypeFilter)) return false;
    if (deckColorFilter) {
      try {
        const cols = JSON.parse(c.colors || "[]");
        if (deckColorFilter === "C" ? cols.length !== 0 : !cols.includes(deckColorFilter)) return false;
      } catch { return false; }
    }
    if (deckSetFilter && (c.set_code || "").toUpperCase() !== deckSetFilter) return false;
    if (deckOnlyAdded && c.precon_original) return false;
    return true;
  }), [deckCardsSorted, deckNameSearch, deckTypeFilter, deckColorFilter, deckSetFilter, deckOnlyAdded]);

  const filteredDeckQty = useMemo(() =>
    filteredDeckCards.reduce((s, c) => s + (c.quantity || 1), 0),
    [filteredDeckCards]
  );
  const DECK_PAGE_SIZE = 20;
  const deckTotalPages = Math.max(1, Math.ceil(filteredDeckCards.length / DECK_PAGE_SIZE));
  const pagedDeckCards = useMemo(() =>
    filteredDeckCards.slice((deckPage - 1) * DECK_PAGE_SIZE, deckPage * DECK_PAGE_SIZE),
    [filteredDeckCards, deckPage]
  );

  // ── Guarda de autenticação (todos os hooks já foram chamados acima) ───
  if (!authReady) return (
    <div className="auth-loading">
      <div className="eval-spinner">⚙</div>
      <p>Carregando…</p>
    </div>
  );

  if (!authUser || showLanding) return (
    <LandingPage
      onEnter={handleAuthEnter}
      onBack={authUser ? () => setShowLanding(false) : null}
    />
  );

  const userInitials = authUser.display_name
    .split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();

  return (
    <>
      {/* ── Session bar ── */}
      <div className="session-bar">
        <div className="session-bar-left">
          <div className="session-avatar">{userInitials}</div>
          <div className="session-info">
            <span className="session-name">Olá, {authUser.display_name}</span>
            {sessionElapsed && (
              <span className="session-time">Logado há {sessionElapsed}</span>
            )}
          </div>
        </div>
        <div className="session-bar-actions">
          <button className="session-home" onClick={() => setShowLanding(true)}>⚔ Início</button>
          <button className="session-logout" onClick={handleLogout}>Sair</button>
        </div>
      </div>

      {/* ── LORE: full-screen overlay, outside main app ── */}
      {activeTab === "lore" && <LorePage onClose={() => setActiveTab("collection")} />}


      <main className="app">
      <section className="hero">
        <h1>Magic Collector</h1>
        <p>Cadastre, organize e consulte sua coleção de cartas Magic: The Gathering</p>
      </section>

      <nav className="tabs" role="tablist" aria-label="Navegação principal">
        <button
          type="button"
          className={`tab dashboard-standalone-tab${activeTab === "dashboard" ? " active" : ""}`}
          onClick={() => setActiveTab("dashboard")}
        >
          <span className="tab-icon">🏠</span>
          <span className="tab-label">Dashboard</span>
        </button>
        <NavGroup
          groupId="colecao"
          icon="🃏"
          label="Coleção"
          tabs={[
            { id: "collection", icon: "🃏", label: "Coleção"       },
            { id: "decks",      icon: "🗂",  label: "Decks"         },
            { id: "tokens",     icon: "🎭",  label: "Tokens"        },
            { id: "proxies",    icon: "⚠",  label: "Proxies"       },
            { id: "wishlist",   icon: "🎯",  label: "Desejados"     },
            { id: "analyze",    icon: "🧬",  label: "Análise IA"    },
            { id: "stats",      icon: "📊",  label: "Estatísticas"  },
          ]}
          activeTab={activeTab}
          onSelect={setActiveTab}
          openId={openNavGroup}
          onToggle={setOpenNavGroup}
        />
        <NavGroup
          groupId="partidas"
          icon="⚔"
          label="Partidas"
          tabs={[
            { id: "battles", icon: "⚔",  label: "Batalhas"  },
            { id: "score",   icon: "🎮",  label: "Pontuação" },
          ]}
          activeTab={activeTab}
          onSelect={setActiveTab}
          openId={openNavGroup}
          onToggle={setOpenNavGroup}
        />
        <NavGroup
          groupId="trade"
          icon="💱"
          label="Trade"
          badge={!spikeDismissed && priceSpikes?.count > 0 ? priceSpikes.count : 0}
          tabs={[
            { id: "trade-gainers",     icon: "📈", label: "Valorizaram"    },
            { id: "trade-losers",      icon: "📉", label: "Desvalorizaram" },
            { id: "trade-stable",      icon: "➡️",  label: "Estáveis"       },
            { id: "trade-suggestions", icon: "🤝", label: "Para Trade"     },
            { id: "trade-history",     icon: "📊", label: "Histórico"      },
          ]}
          activeTab={activeTab}
          onSelect={setActiveTab}
          openId={openNavGroup}
          onToggle={setOpenNavGroup}
        />
        <button
          type="button"
          className={`tab lore-standalone-tab${activeTab === "lore" ? " active" : ""}`}
          onClick={() => setActiveTab("lore")}
        >
          <span className="tab-icon">✦</span>
          <span className="tab-label">Lore</span>
        </button>
      </nav>

      {/* ══════════════════════ TRADE ══════════════════════ */}
      {["trade-gainers","trade-losers","trade-stable","trade-suggestions","trade-history"].includes(activeTab) && (
        <section className="trade-section">
          {/* ── Alerta de pico de preço ── */}
          {priceSpikes && priceSpikes.count > 0 && !spikeDismissed && (
            <div className="spike-alert-banner">
              <div className="spike-alert-left">
                <span className="spike-alert-icon">🔔</span>
                <div className="spike-alert-text">
                  <strong>{priceSpikes.count} carta{priceSpikes.count !== 1 ? "s" : ""} com pico de preço</strong>
                  <span className="spike-alert-sub">Subiram ≥{priceSpikes.threshold}% desde a última atualização</span>
                </div>
              </div>
              <div className="spike-alert-right">
                <div className="spike-alert-cards">
                  {(priceSpikes.spikes || []).slice(0, 4).map(s => (
                    <div key={s.card_id} className="spike-mini-card" title={`${s.name} +${Math.round(s.change_pct)}%`}>
                      {s.image_url
                        ? <img src={s.image_url} alt={s.name} className="spike-mini-img" />
                        : <span className="spike-mini-placeholder">{s.rarity}</span>}
                      <span className="spike-mini-pct">+{Math.round(s.change_pct)}%</span>
                    </div>
                  ))}
                  {priceSpikes.count > 4 && <span className="spike-more">+{priceSpikes.count - 4}</span>}
                </div>
                <div className="spike-alert-controls">
                  <label className="spike-threshold-label">
                    Limiar:
                    <input
                      type="number" min="5" max="200" step="5"
                      className="spike-threshold-input"
                      value={spikeThreshold}
                      onChange={e => {
                        const v = Number(e.target.value);
                        setSpikeThreshold(v);
                        try { localStorage.setItem("magic_spike_threshold", String(v)); } catch {}
                      }}
                      onBlur={() => reloadSpikes(spikeThreshold)}
                      onKeyDown={e => e.key === "Enter" && reloadSpikes(spikeThreshold)}
                    />%
                  </label>
                  <button type="button" className="spike-dismiss-btn" onClick={() => setSpikeDismissed(true)} title="Dispensar alertas">✕</button>
                </div>
              </div>
            </div>
          )}
          {priceSpikes && priceSpikes.count === 0 && !spikeDismissed && activeTab === "trade-gainers" && (
            <div className="spike-clear-banner">
              ✅ Nenhum pico de preço ≥{spikeThreshold}% desde a última atualização
              <span className="spike-clear-controls">
                <label>Limiar:
                  <input type="number" min="5" max="200" step="5" className="spike-threshold-input sm"
                    value={spikeThreshold}
                    onChange={e => { const v=Number(e.target.value); setSpikeThreshold(v); try{localStorage.setItem("magic_spike_threshold",String(v));}catch{} }}
                    onBlur={() => reloadSpikes(spikeThreshold)}
                    onKeyDown={e => e.key==="Enter" && reloadSpikes(spikeThreshold)}
                  />%
                </label>
              </span>
            </div>
          )}

          {(activeTab === "trade-gainers" || activeTab === "trade-losers" || activeTab === "trade-stable") && (() => {
            const dataMap = { "trade-gainers": tradeGainers, "trade-losers": tradeLosers, "trade-stable": tradeStable };
            const titleMap = { "trade-gainers": "📈 Valorizaram", "trade-losers": "📉 Desvalorizaram", "trade-stable": "➡️ Estáveis" };
            const descMap  = { "trade-gainers": "Cartas que mais valorizaram desde o primeiro registro. Clique em 📊 para ver o histórico.", "trade-losers": "Cartas que mais desvalorizaram. Bom para adquirir ou remover do deck.", "trade-stable": "Cartas com variação inferior a 5% — valor previsível, bom para trades seguros." };
            const emptyMap = { "trade-gainers": "Nenhuma carta com valorização ≥10% registrada ainda.", "trade-losers": "Nenhuma carta com queda ≥10% registrada ainda.", "trade-stable": "Nenhuma carta estável com histórico suficiente." };
            const data = dataMap[activeTab];
            const hasFilter = tradeSearch !== "" || tradeRarityFilter !== "" || tradeFoilFilter !== "";
            const activeFilterCount = [tradeSearch, tradeRarityFilter, tradeFoilFilter].filter(Boolean).length;
            const visibleCount = (() => {
              if (!data) return 0;
              let r = data;
              if (tradeSearch) { const q = tradeSearch.toLowerCase(); r = r.filter(x => x.name.toLowerCase().includes(q) || (x.set_code||"").toLowerCase().includes(q)); }
              if (tradeRarityFilter) r = r.filter(x => x.rarity === tradeRarityFilter);
              if (tradeFoilFilter === "1") r = r.filter(x => x.foil);
              if (tradeFoilFilter === "0") r = r.filter(x => !x.foil);
              return r.length;
            })();
            return (
              <div className="trade-content">
                <h2 className="trade-title">{titleMap[activeTab]}</h2>
                <div className="trade-section-desc">{descMap[activeTab]}</div>

                {/* Painel de filtros */}
                <div className="filter-panel" style={{marginBottom:"12px"}}>
                  <div className="filter-panel-header">
                    <span className="filter-result-count">
                      <strong>{visibleCount.toLocaleString("pt-BR")}</strong> carta{visibleCount !== 1 ? "s" : ""}
                      {data && data.length !== visibleCount && <span className="filter-qty-sub"> de {data.length}</span>}
                    </span>
                    <div className="filter-panel-actions">
                      <button type="button"
                        className={`filter-toggle-btn${tradeFiltersExpanded ? " active" : ""}${hasFilter ? " has-active" : ""}`}
                        onClick={() => setTradeFiltersExpanded(v => !v)}>
                        ⚙ Filtros{hasFilter ? ` (${activeFilterCount})` : ""}{tradeFiltersExpanded ? " ▲" : " ▼"}
                      </button>
                    </div>
                  </div>
                  {tradeFiltersExpanded && (
                    <div className="filter-panel-body">
                      <div className="filter-row">
                        <div className="filter-group" style={{flex:"1 1 180px"}}>
                          <label className="filter-group-label">Busca</label>
                          <input className="filter-select" type="search" placeholder="Nome ou set…"
                            value={tradeSearch} onChange={e => setTradeSearch(e.target.value)} />
                        </div>
                        <div className="filter-group">
                          <label className="filter-group-label">Raridade</label>
                          <select className="filter-select" value={tradeRarityFilter} onChange={e => setTradeRarityFilter(e.target.value)}>
                            <option value="">Todas</option>
                            <option value="L">🌿 Land</option>
                            <option value="C">◆ Common</option>
                            <option value="U">◈ Uncommon</option>
                            <option value="R">◇ Rare</option>
                            <option value="M">★ Mythic</option>
                          </select>
                        </div>
                        <div className="filter-group">
                          <label className="filter-group-label">Foil</label>
                          <select className="filter-select" value={tradeFoilFilter} onChange={e => setTradeFoilFilter(e.target.value)}>
                            <option value="">Todas</option>
                            <option value="1">✦ Somente Foil</option>
                            <option value="0">Sem Foil</option>
                          </select>
                        </div>
                      </div>
                      {hasFilter && (
                        <div className="filter-row filter-clear-row">
                          <button type="button" className="filter-clear-all-btn"
                            onClick={() => { setTradeSearch(""); setTradeRarityFilter(""); setTradeFoilFilter(""); }}>
                            ✕ Limpar filtros
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <MovementTable data={data} loading={tradeLoading} emptyMsg={emptyMap[activeTab]} onHistory={openTradeHistory}
                  search={tradeSearch} rarityFilter={tradeRarityFilter} foilFilter={tradeFoilFilter}
                  sortKey={tradeSort} sortOrder={tradeSortOrder} onSortChange={handleTradeSort} />
              </div>
            );
          })()}
          {activeTab === "trade-suggestions" && (
            <div className="trade-content">
              <h2 className="trade-title">🤝 Para Trade</h2>
              <div className="trade-suggestion-toolbar">
                <label className="trade-filter-label">Valor mínimo (USD)</label>
                <input type="number" min="0.5" step="0.5" value={tradeMinPrice} className="trade-filter-input"
                  onChange={e => setTradeMinPrice(parseFloat(e.target.value) || 2)}
                  onBlur={() => { setTradeSuggestions(null); getTradeSuggestions(tradeMinPrice).then(setTradeSuggestions).catch(() => setTradeSuggestions([])); }}
                />
              </div>
              {tradeLoading && <div className="trade-loading">Carregando…</div>}
              {!tradeLoading && tradeSuggestions && tradeSuggestions.length === 0 && (
                <div className="trade-empty">Nenhuma carta acima de ${tradeMinPrice} com histórico de preço.</div>
              )}
              {!tradeLoading && tradeSuggestions && tradeSuggestions.length > 0 && (
                <div className="trade-table-wrap">
                  <table className="trade-table">
                    <thead><tr>
                      <th>Carta</th><th>Preço Atual</th><th>Valor Sugerido</th><th>Variação</th><th>Status</th>
                    </tr></thead>
                    <tbody>{tradeSuggestions.map(s => (
                      <tr key={s.card_id} className="trade-row" onClick={() => openTradeHistory(s)}>
                        <td className="trade-cell-name">
                          {s.image_url && <img src={s.image_url} alt="" className="trade-thumb" />}
                          <div>
                            <div className="trade-name">{s.name}{s.foil && <span className="foil-text"> ✦</span>}</div>
                            <div className="trade-meta">
                              <span className="trade-set">{(s.set_code||"").toUpperCase()}</span>
                              {s.rarity && <span className="rarity" style={{color: rarityColor[s.rarity]}}>{s.rarity}</span>}
                              <span className="trade-qty">×{s.quantity}</span>
                            </div>
                          </div>
                        </td>
                        <td className="trade-cell-price trade-price-curr">${s.current_price.toFixed(2)}</td>
                        <td className="trade-cell-price trade-suggested">${s.suggested_value.toFixed(2)}</td>
                        <td className={`trade-cell-pct ${s.change_pct >= 0 ? "trade-up" : "trade-down"}`}>
                          {s.change_pct >= 0 ? "▲" : "▼"} {Math.abs(s.change_pct).toFixed(1)}%
                        </td>
                        <td className="trade-cell-peak">
                          {s.at_peak ? <span className="trade-peak-badge" title="No pico histórico">🔝 Pico</span> : "—"}
                        </td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              )}
            </div>
          )}
          {activeTab === "trade-history" && (
            <div className="trade-content">
              <h2 className="trade-title">📊 Histórico</h2>
              <div className="trade-history-search-row">
                <input type="text" placeholder="Buscar carta pelo nome…" value={tradeHistorySearch}
                  className="trade-history-search" onChange={e => setTradeHistorySearch(e.target.value)} />
                {tradeHistorySearch.length >= 2 && (() => {
                  const q = tradeHistorySearch.toLowerCase();
                  const pool = [...(tradeGainers||[]), ...(tradeLosers||[]), ...(tradeStable||[]), ...(tradeSuggestions||[])];
                  const seen = new Set();
                  const results = pool.filter(c => { if (seen.has(c.card_id)) return false; seen.add(c.card_id); return c.name.toLowerCase().includes(q); }).slice(0, 8);
                  return results.length > 0 ? (
                    <div className="trade-search-results">
                      {results.map(c => (
                        <button key={c.card_id} type="button" className="trade-search-item" onClick={() => { openTradeHistory(c); setTradeHistorySearch(""); }}>
                          {c.name} <span className="trade-set">{(c.set_code||"").toUpperCase()}</span>
                        </button>
                      ))}
                    </div>
                  ) : null;
                })()}
              </div>
              {tradeHistoryCard && (
                <div className="trade-history-card">
                  <div className="trade-history-card-header">
                    {tradeHistoryCard.image_url && <img src={tradeHistoryCard.image_url} alt="" className="trade-history-img" />}
                    <div>
                      <h3 className="trade-history-card-name">{tradeHistoryCard.name}{tradeHistoryCard.foil && <span className="foil-text"> ✦</span>}</h3>
                      <p className="trade-meta">{(tradeHistoryCard.set_code||"").toUpperCase()} · ×{tradeHistoryCard.quantity} · ${(tradeHistoryCard.current_price||tradeHistoryCard.price_usd||0).toFixed(2)}</p>
                    </div>
                  </div>
                  {tradeHistoryLoading && <div className="trade-loading">Carregando histórico…</div>}
                  {!tradeHistoryLoading && tradeHistoryData && (
                    tradeHistoryData.length < 2
                      ? <div className="trade-empty">Dados insuficientes para o gráfico (mínimo 2 registros).</div>
                      : <div className="trade-chart-wrap">
                          <PriceChart history={tradeHistoryData} width={520} height={160} label={tradeHistoryCard.name} />
                          <table className="trade-history-table">
                            <thead><tr><th>Data</th><th>Preço USD</th></tr></thead>
                            <tbody>{[...tradeHistoryData].reverse().map((p, i) => (
                              <tr key={i}><td>{p.date}</td><td>${p.price_usd.toFixed(2)}</td></tr>
                            ))}</tbody>
                          </table>
                        </div>
                  )}
                </div>
              )}
              <div className="trade-portfolio-section">
                <h3 className="trade-portfolio-title">📈 Valor total da coleção ao longo do tempo</h3>
                {tradeLoading && <div className="trade-loading">Carregando…</div>}
                {!tradeLoading && portfolioHistory && portfolioHistory.length >= 2 && (
                  <div className="trade-chart-wrap">
                    <PriceChart history={portfolioHistory.map(p => ({ date: p.date, price_usd: p.total_value_usd }))} width={520} height={160} label="Portfólio" />
                  </div>
                )}
                {!tradeLoading && portfolioHistory && portfolioHistory.length < 2 && (
                  <div className="trade-empty">Dados insuficientes. Execute o refresh de preços mais de uma vez.</div>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* ══════════════════════ DASHBOARD ══════════════════════ */}
      {activeTab === "dashboard" && (() => {
        const s = statsData;
        const battles = dashBattles || [];
        const topCards   = s?.top_cards     || [];
        const topByRarity = s?.top_by_rarity || [];
        const byRarity   = s?.by_rarity     || [];
        const byColor    = s?.by_color      || [];
        const byType     = s?.by_type       || [];
        const topQty     = s?.top_quantity  || [];
        const totalValue    = s?.estimated_value_usd || 0;
        const deckValue     = s?.deck_value_usd      || 0;
        const nonDeckValue  = s?.non_deck_value_usd  || 0;
        const totalUnique = s?.unique_cards    || 0;
        const totalQty    = s?.total_quantity  || 0;
        const foilQty     = s?.foil_quantity   || 0;
        const thisWeek    = s?.cards_this_week || 0;

        // helper: formata valor monetário de forma compacta ($1.2k)
        function fmtVal(v) {
          if (v >= 10000) return `$${(v/1000).toFixed(1)}k`;
          if (v >= 1000)  return `$${(v/1000).toFixed(2)}k`;
          return `$${v.toFixed(2)}`;
        }

        // Decks mais caros (top 5)
        const topDecks = [...decks].filter(d => d.estimated_value_usd > 0)
          .sort((a, b) => b.estimated_value_usd - a.estimated_value_usd).slice(0, 5);
        // Decks mais recentes (top 4)
        const recentDecks = [...decks].sort((a, b) => (b.id || 0) - (a.id || 0)).slice(0, 4);
        // Trade summary
        const biggestGainer = (tradeGainers || []).reduce((best, c) => (!best || c.change_pct > best.change_pct ? c : best), null);
        const biggestLoser  = (tradeLosers  || []).reduce((best, c) => (!best || c.change_pct < best.change_pct ? c : best), null);

        // ── Gráfico SVG: barras horizontais ─────────────────────────────
        function BarChart({ data, colorFn, labelKey, valueKey, title }) {
          const max = Math.max(...data.map(d => d[valueKey]), 1);
          return (
            <div className="dash-chart-card">
              <h3 className="dash-card-title">{title}</h3>
              <div className="dash-bar-list">
                {data.map((d, i) => (
                  <div key={i} className="dash-bar-row">
                    <span className="dash-bar-label">{d[labelKey]}</span>
                    <div className="dash-bar-track">
                      <div className="dash-bar-fill" style={{ width: `${(d[valueKey]/max)*100}%`, background: colorFn(d) }} />
                    </div>
                    <span className="dash-bar-val">{d[valueKey].toLocaleString("pt-BR")}</span>
                  </div>
                ))}
              </div>
            </div>
          );
        }

        // ── Gráfico SVG: donut ───────────────────────────────────────────
        function DonutChart({ data, colorFn, labelKey, valueKey, title, centerLabel }) {
          const total = data.reduce((s, d) => s + d[valueKey], 0) || 1;
          const r = 44, cx = 56, cy = 56, stroke = 14;
          const circ = 2 * Math.PI * r;
          let offset = 0;
          const slices = data.map(d => {
            const pct = d[valueKey] / total;
            const dash = pct * circ;
            const gap = circ - dash;
            const slice = { d, dash, gap, offset, color: colorFn(d) };
            offset += dash;
            return slice;
          });
          return (
            <div className="dash-chart-card">
              <h3 className="dash-card-title">{title}</h3>
              <div className="dash-donut-wrap">
                <svg viewBox="0 0 112 112" width="112" height="112" style={{flexShrink:0}}>
                  <circle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth={stroke}/>
                  {slices.map((sl, i) => (
                    <circle key={i} cx={cx} cy={cy} r={r} fill="none"
                      stroke={sl.color} strokeWidth={stroke}
                      strokeDasharray={`${sl.dash} ${sl.gap}`}
                      strokeDashoffset={circ/4 - sl.offset}
                      style={{transition:"stroke-dasharray .4s"}} />
                  ))}
                  <text x={cx} y={cy-5} textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--text)">{centerLabel || total.toLocaleString("pt-BR")}</text>
                  <text x={cx} y={cy+10} textAnchor="middle" fontSize="8" fill="var(--text-muted)">total</text>
                </svg>
                <div className="dash-donut-legend">
                  {data.map((d, i) => (
                    <div key={i} className="dash-legend-row">
                      <span className="dash-legend-dot" style={{background: colorFn(d)}}/>
                      <span className="dash-legend-label">{d[labelKey]}</span>
                      <span className="dash-legend-val">{d[valueKey].toLocaleString("pt-BR")}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          );
        }

        const COLOR_MAP = { W:"#f9fafb", U:"#3b82f6", B:"#6b21a8", R:"#ef4444", G:"#22c55e", C:"#9ca3af" };
        const COLOR_LABEL = { W:"Branco", U:"Azul", B:"Preto", R:"Vermelho", G:"Verde", C:"Incolor" };
        const TYPE_COLOR = {
          "Criatura":"#4ade80","Instantâneo":"#60a5fa","Feitiço":"#f87171",
          "Encantamento":"#c084fc","Artefato":"#94a3b8","Terreno":"#a3e635",
          "Planeswalker":"#fb923c","Battle":"#f43f5e","Outro":"#64748b",
        };

        return (
          <section className="dashboard-section tab-content">
            {dashLoading && !s && <div className="dash-loading"><div className="eval-spinner">⚙</div><p>Carregando…</p></div>}
            {s && (<>

              {/* ── KPI tiles: linha financeira ── */}
              <div className="dash-value-row">
                <div className="dash-tile dash-tile-hero">
                  <div className="dash-tile-shimmer" />
                  <div className="dash-tile-icon">💎</div>
                  <div className="dash-tile-data">
                    <div className="dash-tile-label">Valor da coleção</div>
                    <div className="dash-tile-num">{fmtVal(totalValue)}</div>
                  </div>
                </div>
                <div className="dash-tile dash-tile-fin">
                  <div className="dash-tile-icon">🗂</div>
                  <div className="dash-tile-data">
                    <div className="dash-tile-label">Em decks</div>
                    <div className="dash-tile-num">{fmtVal(deckValue)}</div>
                    {totalValue > 0 && <div className="dash-tile-pct">{Math.round(deckValue/totalValue*100)}% do total</div>}
                  </div>
                </div>
                <div className="dash-tile dash-tile-fin">
                  <div className="dash-tile-icon">📤</div>
                  <div className="dash-tile-data">
                    <div className="dash-tile-label">Fora de decks</div>
                    <div className="dash-tile-num">{fmtVal(nonDeckValue)}</div>
                    {totalValue > 0 && <div className="dash-tile-pct">{Math.round(nonDeckValue/totalValue*100)}% do total</div>}
                  </div>
                </div>
              </div>

              {/* ── KPI tiles: linha de stats ── */}
              <div className="dash-stats-row">
                {[
                  { icon:"🃏", label:"Cartas únicas", val: totalUnique.toLocaleString("pt-BR") },
                  { icon:"📦", label:"Total cópias",  val: totalQty.toLocaleString("pt-BR") },
                  { icon:"✦",  label:"Foil",          val: foilQty.toLocaleString("pt-BR") },
                  { icon:"📅", label:"Esta semana",   val: `+${thisWeek}` },
                  { icon:"🗂", label:"Decks",         val: decks.length.toString() },
                ].map(t => (
                  <div key={t.label} className="dash-tile dash-tile-stat">
                    <div className="dash-tile-icon">{t.icon}</div>
                    <div className="dash-tile-data">
                      <div className="dash-tile-label">{t.label}</div>
                      <div className="dash-tile-num">{t.val}</div>
                    </div>
                  </div>
                ))}
              </div>

              {/* ── Linha 1: 3 gráficos ── */}
              <div className="dash-charts-row">
                {/* Gráfico: Por Tipo */}
                <BarChart
                  title="🃏 Por Tipo"
                  data={byType}
                  labelKey="type_group"
                  valueKey="count"
                  colorFn={d => TYPE_COLOR[d.type_group] || "#64748b"}
                />

                {/* Gráfico: Por Cor */}
                <DonutChart
                  title="🎨 Por Cor"
                  data={byColor.map(d => ({ ...d, label: COLOR_LABEL[d.color] || d.color }))}
                  labelKey="label"
                  valueKey="count"
                  colorFn={d => COLOR_MAP[d.color] || "#888"}
                />

                {/* Gráfico: Por Raridade */}
                <BarChart
                  title="💠 Por Raridade"
                  data={byRarity}
                  labelKey="rarity"
                  valueKey="quantity"
                  colorFn={d => rarityColor[d.rarity] || "#888"}
                />
              </div>

              {/* ── Linha 2: cartas valiosas + mais caras por raridade + mais cópias + batalhas ── */}
              <div className="dash-main-row dash-row-fixed">
                {/* Top cartas mais valiosas */}
                <div className="dash-card">
                  <h3 className="dash-card-title">🏆 Mais Valiosas</h3>
                  <div className="dash-card-scroll">
                    {topCards.length === 0 && <p className="dash-empty">Nenhuma carta com preço.</p>}
                    {topCards.map(c => (
                      <div key={c.id} className="dash-top-card-row" onClick={() => { setSelectedCardId(c.id); setShowCardDetail(true); }}>
                        {c.image_url ? <img src={c.image_url} alt="" className="dash-top-card-img" /> : <div className="dash-top-card-img dash-top-card-img-placeholder">?</div>}
                        <div className="dash-top-card-info">
                          <div className="dash-top-card-name">{c.name}{c.foil && <span className="foil-text"> ✦</span>}</div>
                          <div className="dash-top-card-meta">
                            <span className="dash-top-card-set">{(c.set_code||"").toUpperCase()}</span>
                            {c.rarity && <span className="rarity" style={{color:rarityColor[c.rarity]}}>{c.rarity}</span>}
                          </div>
                        </div>
                        <div className="dash-top-card-price">${c.price_usd.toFixed(2)}</div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Cartas com mais cópias */}
                <div className="dash-card">
                  <h3 className="dash-card-title">📋 Mais Cópias</h3>
                  <div className="dash-card-scroll">
                    {topQty.length === 0 && <p className="dash-empty">Nenhuma carta com mais de 1 cópia.</p>}
                    {topQty.map(c => (
                      <div key={c.id} className="dash-top-card-row" onClick={() => { setSelectedCardId(c.id); setShowCardDetail(true); }}>
                        {c.image_url ? <img src={c.image_url} alt="" className="dash-top-card-img" /> : <div className="dash-top-card-img dash-top-card-img-placeholder">?</div>}
                        <div className="dash-top-card-info">
                          <div className="dash-top-card-name">{c.name}{c.foil && <span className="foil-text"> ✦</span>}</div>
                          <div className="dash-top-card-meta">
                            <span className="dash-top-card-set">{(c.set_code||"").toUpperCase()}</span>
                            {c.rarity && <span className="rarity" style={{color:rarityColor[c.rarity]}}>{c.rarity}</span>}
                          </div>
                        </div>
                        <div className="dash-top-card-price" style={{color:"var(--gold)"}}>×{c.quantity}</div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Últimas batalhas */}
                <div className="dash-card">
                  <h3 className="dash-card-title">⚔ Últimas Batalhas</h3>
                  <div className="dash-card-scroll">
                    {battles.length === 0 && <p className="dash-empty">Nenhuma batalha registrada.</p>}
                    {battles.map((b, i) => (
                      <div key={i} className={`dash-battle-row dash-battle-${b.result}`}>
                        <span className="dash-battle-icon">{b.result==='win'?'✅':b.result==='loss'?'❌':'🤝'}</span>
                        <span className="dash-battle-style">{b.game_style||'Commander'}</span>
                        {b.opponent && <span className="dash-battle-opp">vs {b.opponent}</span>}
                        <span className="dash-battle-date">{(b.played_at||'').slice(0,10)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* ── Linha 3: decks ── */}
              <div className="dash-main-row dash-row-fixed">
                <div className="dash-card">
                  <h3 className="dash-card-title">💰 Decks Mais Caros</h3>
                  <div className="dash-card-scroll">
                    {topDecks.length === 0 && <p className="dash-empty">Nenhum deck precificado.</p>}
                    {topDecks.map(d => (
                      <div key={d.id} className="dash-deck-row" onClick={() => setActiveTab("decks")}>
                        {d.icon_uri ? <img src={d.icon_uri} alt="" className="dash-deck-icon" /> : <span className="dash-deck-icon-placeholder">🗂</span>}
                        <div className="dash-deck-info">
                          <div className="dash-deck-name">{d.name}</div>
                          <div className="dash-deck-meta">{d.card_count} cartas</div>
                        </div>
                        <div className="dash-deck-value">${d.estimated_value_usd.toFixed(2)}</div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="dash-card">
                  <h3 className="dash-card-title">🆕 Decks Recentes</h3>
                  <div className="dash-card-scroll">
                    {recentDecks.length === 0 && <p className="dash-empty">Nenhum deck cadastrado.</p>}
                    {recentDecks.map(d => (
                      <div key={d.id} className="dash-deck-row" onClick={() => setActiveTab("decks")}>
                        {d.icon_uri ? <img src={d.icon_uri} alt="" className="dash-deck-icon" /> : <span className="dash-deck-icon-placeholder">🗂</span>}
                        <div className="dash-deck-info">
                          <div className="dash-deck-name">{d.name}</div>
                          <div className="dash-deck-meta">{d.card_count} cartas
                            {d.deck_origin === "precon" && <span style={{marginLeft:"6px",fontSize:".68rem",color:"var(--gold-dim)"}}>📦</span>}
                            {d.deck_origin === "precon_modified" && <span style={{marginLeft:"6px",fontSize:".68rem",color:"var(--gold-dim)"}}>✂</span>}
                          </div>
                        </div>
                        {d.estimated_value_usd > 0 && <div className="dash-deck-value">${d.estimated_value_usd.toFixed(2)}</div>}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="dash-card">
                  <h3 className="dash-card-title">🕐 Cadastradas Recentemente</h3>
                  <div className="dash-card-scroll">
                    {!dashRecentCards && <p className="dash-empty">Carregando…</p>}
                    {(dashRecentCards||[]).length === 0 && dashRecentCards && <p className="dash-empty">Nenhuma carta.</p>}
                    {(dashRecentCards||[]).map(c => (
                      <div key={c.id} className="dash-top-card-row" onClick={() => { setSelectedCardId(c.id); setShowCardDetail(true); }}>
                        {c.image_url ? <img src={c.image_url} alt="" className="dash-top-card-img" /> : <div className="dash-top-card-img dash-top-card-img-placeholder">?</div>}
                        <div className="dash-top-card-info">
                          <div className="dash-top-card-name">{c.name}{c.foil && <span className="foil-text"> ✦</span>}</div>
                          <div className="dash-top-card-meta">
                            <span className="dash-top-card-set">{(c.set_code||"").toUpperCase()}</span>
                            {c.rarity && <span className="rarity" style={{color:rarityColor[c.rarity]}}>{c.rarity}</span>}
                          </div>
                        </div>
                        {c.price_usd > 0 && <div className="dash-top-card-price">${c.price_usd.toFixed(2)}</div>}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* ── Game Changers ── */}
              {(() => {
                const gc = dashGameChangers;
                const gcList   = gc?.data || [];
                const gcOwned  = gcList.filter(c => c.owned_count > 0);
                const gcTotal  = gc?.total || 0;
                const syncedAt = gc?.synced_at ? gc.synced_at.slice(0,10) : null;
                const COLOR_MAP_GC = { W:"#f9fafb", U:"#3b82f6", B:"#8b5cf6", R:"#ef4444", G:"#22c55e", C:"#9ca3af" };

                return (
                  <div className="dash-gc-section">
                    <div className="dash-gc-header">
                      <div>
                        <h3 className="dash-card-title" style={{marginBottom:".15rem"}}>⚡ Game Changers</h3>
                        <span className="dash-gc-meta">
                          {gcTotal > 0
                            ? <>{gcOwned.length} <span style={{color:"var(--text-muted)"}}>de {gcTotal} possuídas</span></>
                            : <span style={{color:"var(--text-muted)"}}>Nenhum dado. Sincronize.</span>}
                          {syncedAt && <span className="dash-gc-sync-date"> · atualizado em {syncedAt}</span>}
                        </span>
                      </div>
                      <button
                        className={`btn-secondary btn-sm${gcSyncing ? " loading" : ""}`}
                        onClick={handleGcSync}
                        disabled={gcSyncing}
                        title="Sincronizar com Scryfall"
                      >
                        {gcSyncing ? "⟳ Sincronizando…" : "⟳ Sincronizar"}
                      </button>
                    </div>

                    {gcOwned.length > 0 && (
                      <div className="dash-gc-grid">
                        {gcOwned.map(c => {
                          const colors = (() => { try { return JSON.parse(c.colors); } catch { return []; } })();
                          const mainColor = colors[0] || "C";
                          return (
                            <div key={c.id} className="dash-gc-card" title={c.name}
                              onClick={() => { setSearch(c.name); setActiveTab("collection"); }}>
                              {c.image_url
                                ? <img src={c.image_url} alt={c.name} className="dash-gc-img" />
                                : <div className="dash-gc-img dash-gc-img-ph" style={{background: COLOR_MAP_GC[mainColor] + "22"}}>?</div>
                              }
                              <div className="dash-gc-info">
                                <div className="dash-gc-name">{c.name}</div>
                                <div className="dash-gc-badges">
                                  {c.rarity && <span className="rarity" style={{color:rarityColor[c.rarity]}}>{c.rarity}</span>}
                                  {colors.map(col => (
                                    <span key={col} className="dash-gc-color-dot" style={{background: COLOR_MAP_GC[col] || "#888"}} title={col} />
                                  ))}
                                  {c.owned_count > 1 && <span className="dash-gc-owned-count">×{c.owned_count}</span>}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {gcTotal > 0 && gcOwned.length === 0 && (
                      <p className="dash-empty">Você ainda não possui nenhum Game Changer na coleção.</p>
                    )}
                  </div>
                );
              })()}

              {/* ── Trade summary ── */}
              {(tradeGainers || tradeLosers) && (
                <div className="dash-main-row">
                  <div className="dash-card" style={{flex:"1 1 100%"}}>
                    <h3 className="dash-card-title">💱 Resumo de Trade</h3>
                    <div className="dash-trade-row">
                      <div className="dash-trade-block dash-trade-up" onClick={() => setActiveTab("trade-gainers")}>
                        <div className="dash-trade-block-label">📈 Valorizaram</div>
                        <div className="dash-trade-block-num">{(tradeGainers||[]).length}</div>
                        {biggestGainer && <div className="dash-trade-block-best">Maior: <strong>{biggestGainer.name}</strong> <span className="trade-up">▲{Math.abs(biggestGainer.change_pct).toFixed(1)}%</span></div>}
                      </div>
                      <div className="dash-trade-block dash-trade-down" onClick={() => setActiveTab("trade-losers")}>
                        <div className="dash-trade-block-label">📉 Desvalorizaram</div>
                        <div className="dash-trade-block-num">{(tradeLosers||[]).length}</div>
                        {biggestLoser && <div className="dash-trade-block-best">Maior: <strong>{biggestLoser.name}</strong> <span className="trade-down">▼{Math.abs(biggestLoser.change_pct).toFixed(1)}%</span></div>}
                      </div>
                      <div className="dash-trade-block" onClick={() => setActiveTab("trade-stable")}>
                        <div className="dash-trade-block-label">➡️ Estáveis</div>
                        <div className="dash-trade-block-num">{(tradeStable||[]).length}</div>
                        <div className="dash-trade-block-best">Variação &lt;5%</div>
                      </div>
                      <div className="dash-trade-block" onClick={() => setActiveTab("trade-suggestions")}>
                        <div className="dash-trade-block-label">🤝 Para Trade</div>
                        <div className="dash-trade-block-num">{(tradeSuggestions||[]).length || "—"}</div>
                        <div className="dash-trade-block-best">Acima de ${tradeMinPrice}</div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ── Ações rápidas ── */}
              <div className="dash-actions">
                <button type="button" className="dash-action-btn" onClick={() => setActiveTab("collection")}>🃏 Coleção</button>
                <button type="button" className="dash-action-btn" onClick={() => setActiveTab("decks")}>🗂 Decks</button>
                <button type="button" className="dash-action-btn" onClick={() => setActiveTab("trade-gainers")}>💱 Trade</button>
                <button type="button" className="dash-action-btn" onClick={() => setActiveTab("stats")}>📊 Stats</button>
              </div>
            </>)}
          </section>
        );
      })()}

      {activeTab === "decks" && (
        managingDeck ? (
          <div className="deck-manage">
            <div className="deck-manage-header">
              <button type="button" className="back-btn" onClick={() => setManagingDeck(null)}>← Voltar</button>
              <div className="deck-manage-title">
                {managingDeck.icon_uri
                  ? <img src={managingDeck.icon_uri} className="deck-icon-lg" alt={managingDeck.set_code} />
                  : managingDeck.set_code && <span className="deck-set-code-lg">{managingDeck.set_code.toUpperCase()}</span>
                }
                <div className="deck-manage-title-text">
                  <h2>
                    {managingDeck.name}
                    {managingDeck.commander && <span className="commander-badge">CMD</span>}
                  </h2>
                  <div className="deck-manage-meta">
                    <ColorPips colors={managingDeck.colors} />
                    <span className="total-badge">{deckTotalQuantity} cartas</span>
                    <span className="unique-badge">{deckCards.length} únicas</span>
                    <span className="unique-badge">{unassignedTotal} sem deck</span>
                    {deckAnomalies.length > 0 && (
                      <button type="button" className="deck-anomaly-btn" onClick={() => setDeckAnomalyModal(true)}>
                        ⚠️ {deckAnomalies.length} anomalia{deckAnomalies.length > 1 ? "s" : ""}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="deck-inner-tabs">
              <button type="button" className={`deck-inner-tab${deckInnerTab === "cards" ? " active" : ""}`} onClick={() => setDeckInnerTab("cards")}>🃏 Cartas</button>
              <button type="button" className={`deck-inner-tab${deckInnerTab === "curve" ? " active" : ""}`} onClick={() => setDeckInnerTab("curve")}>📊 Curva</button>
              <button type="button" className={`deck-inner-tab${deckInnerTab === "eval" ? " active" : ""}`} onClick={() => setDeckInnerTab("eval")}>
                🤖 Avaliação IA
                {managingDeck.evaluated_at && <span className="eval-badge">✓</span>}
              </button>
              {managingDeck.commander && (
                <button type="button" className={`deck-inner-tab${deckInnerTab === "validate" ? " active" : ""}`}
                  onClick={() => { setDeckInnerTab("validate"); if (!deckValidation) handleValidateDeck(managingDeck.id); }}>
                  ✅ Validar
                  {deckValidation && !deckValidation.error && (
                    <span className={`validate-status-dot ${deckValidation.valid ? "dot-valid" : "dot-invalid"}`} />
                  )}
                </button>
              )}
            </div>

            {deckInnerTab === "cards" && (
              <div className="deck-manage-grid">
                <section className="card list-section">
                  <div className="list-header">
                    <h3 className="section-title">
                      No deck <span className="total-badge">{deckTotalQuantity}</span>
                      <span className="unique-badge">{deckCards.length} únicas</span>
                      {deckCardsLoading && <span className="deck-loading-dot" title="Carregando…">⟳</span>}
                      {(deckTypeFilter || deckColorFilter || deckSetFilter || deckNameSearch) && (
                        <span className="unique-badge" style={{color:"var(--gold)"}}>
                          {filteredDeckCards.length} filtradas
                        </span>
                      )}
                    </h3>
                    {deckCards.length > 0 && (
                      <div className="deck-export-btns">
                        <button type="button" className="deck-export-btn" title="Exportar cartas do deck em CSV" onClick={handleExportDeckCSV}>
                          ↓ CSV
                        </button>
                        <button type="button" className="deck-export-btn deck-export-btn-xlsx" title="Exportar cartas do deck em XLSX" onClick={handleExportDeckXLSX}>
                          ↓ XLSX
                        </button>
                        <button type="button" className="deck-export-btn deck-export-btn-edh" title="Copiar lista para EDHPlay" onClick={handleCopyEDHPlay}>
                          {edhplayCopied ? "✓ Copiado!" : "⎘ EDHPlay"}
                        </button>
                      </div>
                    )}
                  </div>

                  {deckCards.length > 0 && (
                    <div className="filter-panel">
                      {/* Header: counter + badge modificadas + toggle */}
                      <div className="filter-panel-header">
                        <span className="filter-result-count">
                          <strong>{filteredDeckCards.length.toLocaleString("pt-BR")}</strong> carta{filteredDeckCards.length !== 1 ? "s" : ""}{" "}
                          <span className="filter-qty-sub">· {filteredDeckQty.toLocaleString("pt-BR")} cópia{filteredDeckQty !== 1 ? "s" : ""}</span>
                        </span>
                        {isDeckManagingPreconMod && deckAddedCount > 0 && (
                          <button
                            type="button"
                            className={`deck-added-info-btn${deckOnlyAdded ? " active" : ""}`}
                            onClick={() => { setDeckOnlyAdded(v => !v); setDeckPage(1); }}
                            title={deckOnlyAdded ? "Mostrar todas as cartas" : "Mostrar somente cartas adicionadas"}
                          >
                            ✚ {deckAddedCount} modificada{deckAddedCount !== 1 ? "s" : ""}
                          </button>
                        )}
                        <div className="filter-panel-actions">
                          <button
                            type="button"
                            className={`filter-toggle-btn${deckFiltersExpanded ? " active" : ""}${(deckTypeFilter || deckColorFilter || deckSetFilter || deckNameSearch) ? " has-active" : ""}`}
                            onClick={() => setDeckFiltersExpanded(v => !v)}
                          >
                            ⚙ Filtros{(deckTypeFilter || deckColorFilter || deckSetFilter || deckNameSearch) ? ` (${[deckTypeFilter, deckColorFilter, deckSetFilter, deckNameSearch].filter(Boolean).length})` : ""}
                            {deckFiltersExpanded ? " ▲" : " ▼"}
                          </button>
                        </div>
                      </div>

                      {/* Painel expansível */}
                      {deckFiltersExpanded && (
                        <div className="filter-panel-body">
                          {/* Busca por nome */}
                          <div className="filter-row">
                            <div className="filter-group" style={{flex:"1 1 200px"}}>
                              <label className="filter-group-label">Nome</label>
                              <input
                                type="search"
                                className="filter-select"
                                placeholder="Filtrar por nome…"
                                value={deckNameInput}
                                onChange={(e) => {
                                  const v = e.target.value;
                                  setDeckNameInput(v);
                                  clearTimeout(deckNameTimer.current);
                                  deckNameTimer.current = setTimeout(() => { setDeckNameSearch(v); setDeckPage(1); }, 250);
                                }}
                              />
                            </div>
                          </div>

                          {/* Tipo — select com optgroups igual à coleção */}
                          <div className="filter-row">
                            <div className="filter-group filter-group-wide">
                              <label className="filter-group-label">Tipo</label>
                              <select className="filter-select" value={deckTypeFilter} onChange={(e) => { setDeckTypeFilter(e.target.value); setDeckPage(1); }}>
                                <option value="">Todos{_deckTypeFilterCounts["Creature"] !== undefined ? "" : ""}</option>
                                <optgroup label="── Básicos ──">
                                  {_deckTypeFilterCounts["Creature"] > 0 && <option value="Creature">Criatura ({_deckTypeFilterCounts["Creature"]})</option>}
                                  {_deckTypeFilterCounts["Instant"] > 0 && <option value="Instant">Instantâneo ({_deckTypeFilterCounts["Instant"]})</option>}
                                  {_deckTypeFilterCounts["Sorcery"] > 0 && <option value="Sorcery">Feitiço ({_deckTypeFilterCounts["Sorcery"]})</option>}
                                  {_deckTypeFilterCounts["Enchantment"] > 0 && <option value="Enchantment">Encantamento ({_deckTypeFilterCounts["Enchantment"]})</option>}
                                  {_deckTypeFilterCounts["Artifact"] > 0 && <option value="Artifact">Artefato ({_deckTypeFilterCounts["Artifact"]})</option>}
                                  {_deckTypeFilterCounts["Land"] > 0 && <option value="Land">Terreno ({_deckTypeFilterCounts["Land"]})</option>}
                                  {_deckTypeFilterCounts["Planeswalker"] > 0 && <option value="Planeswalker">Planeswalker ({_deckTypeFilterCounts["Planeswalker"]})</option>}
                                  {_deckTypeFilterCounts["Battle"] > 0 && <option value="Battle">Batalha ({_deckTypeFilterCounts["Battle"]})</option>}
                                </optgroup>
                                <optgroup label="── Criaturas ──">
                                  {_deckTypeFilterCounts["Legendary Creature"] > 0 && <option value="Legendary Creature">Criatura Lendária ({_deckTypeFilterCounts["Legendary Creature"]})</option>}
                                  {_deckTypeFilterCounts["Artifact Creature"] > 0 && <option value="Artifact Creature">Criatura Artefato ({_deckTypeFilterCounts["Artifact Creature"]})</option>}
                                  {_deckTypeFilterCounts["Enchantment Creature"] > 0 && <option value="Enchantment Creature">Criatura Encantamento ({_deckTypeFilterCounts["Enchantment Creature"]})</option>}
                                </optgroup>
                                <optgroup label="── Artefatos ──">
                                  {_deckTypeFilterCounts["Legendary Artifact"] > 0 && <option value="Legendary Artifact">Artefato Lendário ({_deckTypeFilterCounts["Legendary Artifact"]})</option>}
                                  {_deckTypeFilterCounts["Equipment"] > 0 && <option value="Equipment">Equipamento ({_deckTypeFilterCounts["Equipment"]})</option>}
                                  {_deckTypeFilterCounts["Vehicle"] > 0 && <option value="Vehicle">Veículo ({_deckTypeFilterCounts["Vehicle"]})</option>}
                                </optgroup>
                                <optgroup label="── Encantamentos ──">
                                  {_deckTypeFilterCounts["Legendary Enchantment"] > 0 && <option value="Legendary Enchantment">Encantamento Lendário ({_deckTypeFilterCounts["Legendary Enchantment"]})</option>}
                                </optgroup>
                                <optgroup label="── Planeswalkers ──">
                                  {_deckTypeFilterCounts["Legendary Planeswalker"] > 0 && <option value="Legendary Planeswalker">Planeswalker Lendário ({_deckTypeFilterCounts["Legendary Planeswalker"]})</option>}
                                </optgroup>
                                <optgroup label="── Terrenos ──">
                                  {_deckTypeFilterCounts["Basic Land"] > 0 && <option value="Basic Land">Terreno Básico ({_deckTypeFilterCounts["Basic Land"]})</option>}
                                  {_deckTypeFilterCounts["Nonbasic Land"] > 0 && <option value="Nonbasic Land">Terreno Não Básico ({_deckTypeFilterCounts["Nonbasic Land"]})</option>}
                                  {_deckTypeFilterCounts["Legendary Land"] > 0 && <option value="Legendary Land">Terreno Lendário ({_deckTypeFilterCounts["Legendary Land"]})</option>}
                                  {_deckTypeFilterCounts["Artifact Land"] > 0 && <option value="Artifact Land">Terreno Artefato ({_deckTypeFilterCounts["Artifact Land"]})</option>}
                                </optgroup>
                                <optgroup label="── Outros ──">
                                  {_deckTypeFilterCounts["Legendary"] > 0 && <option value="Legendary">Lendário (qualquer) ({_deckTypeFilterCounts["Legendary"]})</option>}
                                  {_deckTypeFilterCounts["Token"] > 0 && <option value="Token">Token ({_deckTypeFilterCounts["Token"]})</option>}
                                </optgroup>
                              </select>
                            </div>
                          </div>

                          {/* Cor */}
                          {deckColorCounts.length > 0 && (
                            <div className="filter-row">
                              <div className="filter-group" style={{flex:"1 1 100%"}}>
                                <label className="filter-group-label">Cor</label>
                                <div className="deck-filter-chips">
                                  {deckColorCounts.map(({code, count}) => (
                                    <button key={code} type="button"
                                      className={`deck-filter-chip deck-color-chip dc-${code.toLowerCase()}${deckColorFilter === code ? " active" : ""}`}
                                      onClick={() => { setDeckColorFilter(deckColorFilter === code ? "" : code); setDeckPage(1); }}>
                                      {code} <span className="dfc-count">({count})</span>
                                    </button>
                                  ))}
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Coleção (set) */}
                          {deckSetCounts.length > 1 && (
                            <div className="filter-row">
                              <div className="filter-group" style={{flex:"1 1 100%"}}>
                                <label className="filter-group-label">Coleção (Set)</label>
                                <div className="deck-filter-chips">
                                  {deckSetCounts.map(({set, count}) => (
                                    <button key={set} type="button"
                                      className={`deck-filter-chip${deckSetFilter === set ? " active" : ""}`}
                                      onClick={() => { setDeckSetFilter(deckSetFilter === set ? "" : set); setDeckPage(1); }}>
                                      {set} <span className="dfc-count">({count})</span>
                                    </button>
                                  ))}
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Limpar */}
                          {(deckTypeFilter || deckColorFilter || deckSetFilter || deckNameSearch) && (
                            <div className="filter-row filter-clear-row">
                              <button type="button" className="filter-clear-all-btn"
                                onClick={() => { setDeckTypeFilter(""); setDeckColorFilter(""); setDeckSetFilter(""); setDeckNameSearch(""); setDeckNameInput(""); setDeckOnlyAdded(false); setDeckPage(1); }}>
                                ✕ Limpar todos os filtros
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="list">
                    {pagedDeckCards.map((card) => (
                      <div className={`list-item deck-card-item${card.commander ? " deck-card-commander" : ""}${card.foil ? " is-foil" : ""}${isDeckManagingPreconMod && !card.precon_original ? " deck-card-added" : ""} item-r-${(card.rarity || "x").toLowerCase()}`} key={card.id}>
                        {card.image_url && (
                          <div className={`deck-card-thumb${card.double_faced ? " dfc-thumb" : ""}`}>
                            <img
                              src={(card.double_faced && flippedCards.has(card.id) && card.image_url_back) ? card.image_url_back : card.image_url}
                              alt={card.name} loading="lazy"
                            />
                            {card.double_faced && card.image_url_back && (
                              <button type="button" className="thumb-flip-btn" title="Virar carta"
                                onClick={(e) => toggleFlip(card.id, e)}>↺</button>
                            )}
                          </div>
                        )}
                        <div className="list-item-info">
                          <div className="list-item-name">
                            {card.commander && <span className="deck-cmd-crown" title="Comandante">👑</span>}
                            <strong className={card.foil ? "foil-text" : ""}>{card.name}</strong>
                            {card.foil && <span className="foil-text">✦</span>}
                            <CardColorIcons card={card} />
                            {card.rarity && <span className={`rarity r-${card.rarity.toLowerCase()}`}>{card.rarity}</span>}
                            {card.mana_cost && <span className="deck-card-mana">{card.mana_cost}</span>}
                            {isDeckManagingPreconMod && !card.precon_original && (
                              <span
                                className="precon-tag precon-tag-added"
                                title="Adicionada/substituída — clique para marcar como do pré-con original"
                                onClick={(e) => { e.stopPropagation(); setPreconOriginal(card.id, true).then(() => loadDeckCards(managingDeck.id)); }}
                              >✚ Adicionada</span>
                            )}
                          </div>
                          {card.type && <div className="deck-card-type">{card.type}</div>}
                          <small>
                            {card.set_code || "—"} · #{card.collection_number || "—"} · {card.language} · ×{card.quantity}
                            {card.price_usd > 0 && <span className="deck-card-price"> · ${card.price_usd.toFixed(2)}</span>}
                          </small>
                        </div>
                        <div className="actions">
                          <button type="button"
                            className={`cmd-toggle-btn${card.commander ? " active" : ""}`}
                            title={card.commander ? "Remover como comandante" : "Marcar como comandante"}
                            onClick={() => handleToggleCommander(card)}>👑</button>
                          {isDeckManagingPreconMod && card.precon_original && (
                            <button type="button"
                              className="precon-mark-btn"
                              title="Marcar como adicionada (não era do pré-con original)"
                              onClick={() => setPreconOriginal(card.id, false).then(() => loadDeckCards(managingDeck.id))}>
                              ✚
                            </button>
                          )}
                          <button type="button" onClick={() => handleDeckDetails(card.id)}>Ver</button>
                          <button type="button" className="danger" onClick={() => handleUnassignCard(card.id)}>Remover</button>
                        </div>
                      </div>
                    ))}
                    {filteredDeckCards.length === 0 && deckCards.length > 0 && (
                      <p className="empty">Nenhuma carta nesse filtro.</p>
                    )}
                    {deckCards.length === 0 && <p className="empty">Nenhuma carta no deck.</p>}
                  </div>

                  {deckTotalPages > 1 && (
                    <div className="pagination" style={{marginTop:"0.6rem"}}>
                      <button disabled={deckPage === 1} onClick={() => setDeckPage(p => p - 1)}>‹</button>
                      {Array.from({length: deckTotalPages}, (_, i) => i + 1).map(p => (
                        <button key={p} className={deckPage === p ? "active" : ""} onClick={() => setDeckPage(p)}>{p}</button>
                      ))}
                      <button disabled={deckPage === deckTotalPages} onClick={() => setDeckPage(p => p + 1)}>›</button>
                    </div>
                  )}
                </section>

                <section className="card list-section">
                  <div className="list-header">
                    <div className="list-header-top">
                      <h3 className="section-title">Sem deck <span className="unique-badge">{unassignedTotal}</span></h3>
                    </div>
                    <input className="search-input" type="search" placeholder="Filtrar por nome ou coleção..."
                      value={deckSearch} onChange={(e) => {
                        const q = e.target.value;
                        setDeckSearch(q);
                        clearTimeout(deckSearchTimer.current);
                        deckSearchTimer.current = setTimeout(() => loadUnassigned(1, q), 350);
                      }} />
                  </div>
                  <div className="list">
                    {unassignedCards.map((card) => (
                      <div className={`list-item${card.foil ? " is-foil" : ""} item-r-${(card.rarity || "x").toLowerCase()}`} key={card.id}>
                        <div className="list-item-info">
                          <div className="list-item-name">
                            <strong className={card.foil ? "foil-text" : ""}>{card.name}</strong>
                            {card.foil && <span className="foil-text">✦</span>}
                            <CardColorIcons card={card} />
                            {card.rarity && <span className={`rarity r-${card.rarity.toLowerCase()}`}>{card.rarity}</span>}
                          </div>
                          <small>{card.set_code || "—"} · #{card.collection_number || "—"} · {card.language} · ×{card.quantity}</small>
                        </div>
                        <div className="actions">
                          <button type="button" onClick={() => handleAssignCard(card.id)}>+ Deck</button>
                        </div>
                      </div>
                    ))}
                    {unassignedCards.length === 0 && <p className="empty">Nenhuma carta disponível.</p>}
                  </div>
                  {unassignedTotalPages > 1 && (
                    <div className="pagination">
                      <button type="button" onClick={() => loadUnassigned(unassignedPage - 1, deckSearch)} disabled={unassignedPage <= 1}>‹</button>
                      {Array.from({ length: unassignedTotalPages }, (_, i) => i + 1)
                        .filter((p) => p === 1 || p === unassignedTotalPages || Math.abs(p - unassignedPage) <= 2)
                        .reduce((acc, p, idx, arr) => {
                          if (idx > 0 && p - arr[idx - 1] > 1) acc.push("…");
                          acc.push(p);
                          return acc;
                        }, [])
                        .map((p, i) =>
                          p === "…"
                            ? <span key={`e-${i}`} className="pagination-ellipsis">…</span>
                            : <button key={p} type="button" className={p === unassignedPage ? "active" : ""} onClick={() => loadUnassigned(p, deckSearch)}>{p}</button>
                        )}
                      <button type="button" onClick={() => loadUnassigned(unassignedPage + 1, deckSearch)} disabled={unassignedPage >= unassignedTotalPages}>›</button>
                    </div>
                  )}
                </section>
              </div>
            )}

            {deckInnerTab === "curve" && (() => {
              const deckCards = filteredDeckCards;
              const nonLandCards = deckCards.filter(c => !getCardMainType(c.type).includes('Land'));
              const totalInDeck = deckCards.reduce((s,c) => s+(c.quantity||1), 0);
              return (
                <div className="deck-curve-section tab-content">
                  <div className="deck-curve-row">
                    <div className="deck-curve-block">
                      <h4 className="deck-curve-title">📈 Curva de Mana</h4>
                      <p className="deck-curve-sub">{nonLandCards.length} cartas (sem terrenos) · {totalInDeck} no total</p>
                      <ManaCurveChart cards={nonLandCards} />
                    </div>
                    <div className="deck-curve-block">
                      <h4 className="deck-curve-title">📦 Tipos</h4>
                      <DeckTypeChart cards={deckCards} />
                    </div>
                  </div>
                  {/* Distribuição de cores */}
                  <div className="deck-curve-block deck-curve-colors">
                    <h4 className="deck-curve-title">🎨 Cores</h4>
                    <div className="deck-curve-color-row">
                      {(() => {
                        const colorMap = {};
                        for (const c of deckCards) {
                          try {
                            const cols = JSON.parse(c.colors || '[]');
                            if (cols.length === 0) colorMap['C'] = (colorMap['C']||0) + (c.quantity||1);
                            else cols.forEach(col => { colorMap[col] = (colorMap[col]||0) + (c.quantity||1); });
                          } catch {}
                        }
                        const colorMeta = { W:{label:'Branco',bg:'#f9f7e8',fg:'#333'}, U:{label:'Azul',bg:'#1a4f8a',fg:'#fff'}, B:{label:'Preto',bg:'#1a1a1a',fg:'#ddd'}, R:{label:'Vermelho',bg:'#b22222',fg:'#fff'}, G:{label:'Verde',bg:'#2d6a2d',fg:'#fff'}, C:{label:'Incolor',bg:'#888',fg:'#fff'} };
                        return Object.entries(colorMap).map(([col, n]) => (
                          <div key={col} className="deck-curve-color-pill" style={{background: colorMeta[col]?.bg||'#555', color: colorMeta[col]?.fg||'#fff'}}>
                            <span className="deck-curve-color-name">{colorMeta[col]?.label||col}</span>
                            <span className="deck-curve-color-n">{n}</span>
                          </div>
                        ));
                      })()}
                    </div>
                  </div>
                </div>
              );
            })()}

            {deckInnerTab === "eval" && (
              <div className="eval-panel">
                {evaluating ? (
                  <div className="eval-loading">
                    <div className="eval-spinner">⚙</div>
                    <p className="eval-loading-text">Analisando o deck com IA… pode levar alguns segundos.</p>
                  </div>
                ) : managingDeck.evaluation ? (
                  <>
                    <div className="eval-header">
                      <span className="eval-meta">Gerado em {managingDeck.evaluated_at?.replace("T", " ") ?? ""}</span>
                      <button type="button" className="eval-redo-btn" onClick={handleEvaluate} disabled={evaluating}>♻ Refazer Avaliação</button>
                    </div>
                    <div className="eval-content">{renderEvalContent(managingDeck.evaluation)}</div>
                  </>
                ) : (
                  <div className="eval-empty">
                    <div className="eval-empty-icon">🤖</div>
                    <p>Nenhuma avaliação gerada para este deck ainda.</p>
                    <p className="eval-empty-sub">A IA irá analisar todas as cartas e gerar uma avaliação estratégica completa.</p>
                    <button type="button" className="eval-generate-btn" onClick={handleEvaluate} disabled={evaluating}>
                      ✨ Gerar Avaliação com IA
                    </button>
                  </div>
                )}
              </div>
            )}

            {deckInnerTab === "validate" && managingDeck.commander && (
              <div className="validate-panel">
                {deckValidating ? (
                  <div className="eval-loading">
                    <div className="eval-spinner">⚙</div>
                    <p className="eval-loading-text">Verificando regras Commander…</p>
                  </div>
                ) : deckValidation?.error ? (
                  <div className="validate-error">
                    <p>Erro ao validar o deck. Tente novamente.</p>
                    <button type="button" className="eval-generate-btn" onClick={() => handleValidateDeck(managingDeck.id)}>↺ Tentar novamente</button>
                  </div>
                ) : deckValidation ? (
                  <div className="validate-result">
                    <div className={`validate-banner ${deckValidation.valid ? "banner-valid" : "banner-invalid"}`}>
                      <span className="validate-icon">{deckValidation.valid ? "✅" : "❌"}</span>
                      <div className="validate-banner-text">
                        <strong>{deckValidation.valid ? "Deck válido!" : `${deckValidation.issues.length} problema${deckValidation.issues.length !== 1 ? "s" : ""} encontrado${deckValidation.issues.length !== 1 ? "s" : ""}`}</strong>
                        <span>{deckValidation.card_count} cartas no deck (Commander exige 100)</span>
                      </div>
                      <button type="button" className="validate-rerun-btn" onClick={() => handleValidateDeck(managingDeck.id)}>↺ Reverificar</button>
                    </div>
                    {deckValidation.issues.length > 0 && (
                      <ul className="validate-issues">
                        {deckValidation.issues.map((issue, i) => (
                          <li key={i} className={`validate-issue validate-issue-${issue.code}`}>
                            <span className="validate-issue-icon">
                              {issue.code === "not_commander_deck" ? "🏷️" :
                               issue.code === "wrong_count" ? "🔢" :
                               issue.code === "no_commander" ? "👑" :
                               issue.code === "not_singleton" ? "📋" :
                               issue.code === "color_violation" ? "🎨" : "⚠️"}
                            </span>
                            <span className="validate-issue-msg">{issue.message}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ) : (
                  <div className="eval-empty">
                    <div className="eval-empty-icon">✅</div>
                    <p>Verificação de regras Commander</p>
                    <p className="eval-empty-sub">Checa: 100 cartas, comandante definido, singleton, identidade de cor.</p>
                    <button type="button" className="eval-generate-btn" onClick={() => handleValidateDeck(managingDeck.id)}>
                      Validar Deck
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <section className="grid">
            <form className="card form" onSubmit={handleDeckCreate}>
              <h2>Novo Deck</h2>
              <label>Nome *<input required value={deckForm.name} onChange={(e) => setDeckForm({ ...deckForm, name: e.target.value })} placeholder="Ex: Eldrazi Unbound" /></label>
              <label>
                Código do set
                <input value={deckForm.set_code} onChange={(e) => setDeckForm({ ...deckForm, set_code: e.target.value })} placeholder="Ex: dmu, bro, mkm" />
                <span className="field-hint">Usado para buscar o ícone do set no Scryfall</span>
              </label>
              <label>Descrição<textarea value={deckForm.description} onChange={(e) => setDeckForm({ ...deckForm, description: e.target.value })} placeholder="Notas sobre o deck..." /></label>
              <label className="checkbox-label">
                <input type="checkbox" checked={deckForm.commander} onChange={(e) => setDeckForm({ ...deckForm, commander: e.target.checked })} />
                Commander
              </label>
              <div className="color-picker">
                <span className="color-picker-label">Cores do deck</span>
                <div className="color-pips-row">
                  {MTG_COLORS.map(({ code, cls }) => (
                    <label key={code} className={`color-pip-check cp-${cls}${(deckForm.colors||"").split(",").filter(Boolean).includes(code) ? " selected" : ""}`}>
                      <input type="checkbox"
                        checked={(deckForm.colors||"").split(",").filter(Boolean).includes(code)}
                        onChange={() => setDeckForm({ ...deckForm, colors: toggleColor(deckForm.colors, code) })} />
                      {code}
                    </label>
                  ))}
                </div>
              </div>
              <DeckColorSelect value={deckForm.theme_color} onChange={(v) => setDeckForm({ ...deckForm, theme_color: v })} />
              <label>
                Tipo do deck
                <select value={deckForm.deck_origin} onChange={(e) => setDeckForm({ ...deckForm, deck_origin: e.target.value })}>
                  <option value="custom">🛠 Personalizado</option>
                  <option value="precon">📦 Pré-con (original)</option>
                  <option value="precon_modified">✂ Pré-con com alterações</option>
                </select>
              </label>
              <button type="submit">Criar Deck</button>
            </form>

            <section className="card list-section">
              <div className="list-header">
                <div className="list-header-top">
                  <h2>Meus Decks <span className="total-badge">{filteredDecks.length}/{decks.length}</span></h2>
                  <div className="deck-import-btns">
                    <button type="button" className="import-precon-btn" onClick={() => { setImportModal(true); setImportResult(null); setImportError(""); setImportForm(EMPTY_IMPORT_FORM); }}>Importar Pré-con</button>
                    <button type="button" className="import-precon-btn" onClick={() => { setListModal(true); setListResult(null); setListError(""); setListForm(EMPTY_LIST_FORM); }}>Importar Lista</button>
                  </div>
                </div>

                {/* Filtros da listagem de decks */}
                <div className="deck-list-filters">
                  <input
                    className="deck-list-search"
                    placeholder="Buscar deck..."
                    value={deckListSearch}
                    onChange={(e) => setDeckListFilter("search", e.target.value)}
                  />
                  <select className="filter-select" value={deckListFilterOrigin} onChange={(e) => setDeckListFilter("origin", e.target.value)}>
                    <option value="">Todos os tipos</option>
                    <option value="custom">🛠 Personalizado</option>
                    <option value="precon">📦 Pré-con</option>
                    <option value="precon_modified">✂ Pré-con mod.</option>
                  </select>
                  <select className="filter-select" value={deckListFilterCommander} onChange={(e) => setDeckListFilter("commander", e.target.value)}>
                    <option value="">Commander / Outros</option>
                    <option value="1">★ Commander</option>
                    <option value="0">Outros formatos</option>
                  </select>
                  <select className="filter-select" value={deckListFilterColor} onChange={(e) => setDeckListFilter("color", e.target.value)}>
                    <option value="">Todas as cores</option>
                    <option value="W">⬜ Branco (W)</option>
                    <option value="U">🔵 Azul (U)</option>
                    <option value="B">⚫ Preto (B)</option>
                    <option value="R">🔴 Vermelho (R)</option>
                    <option value="G">🟢 Verde (G)</option>
                    <option value="C">◇ Incolor (C)</option>
                  </select>
                  {(deckListSearch || deckListFilterOrigin || deckListFilterCommander || deckListFilterColor) && (
                    <button type="button" className="filter-clear-btn" onClick={() => { setDeckListSearch(""); setDeckListFilterOrigin(""); setDeckListFilterCommander(""); setDeckListFilterColor(""); setDeckListPage(1); }}>✕ Limpar</button>
                  )}
                </div>
              </div>
              <div className="list deck-list">
                {pagedDecks.map((deck) => (
                  <div className="deck-list-item" key={deck.id} style={getDeckItemStyle(deck.theme_color)}>
                    <div className="deck-list-icon">
                      {deck.icon_uri
                        ? <img src={deck.icon_uri} className="set-icon" alt={deck.set_code} />
                        : <span className="set-icon-placeholder">{deck.set_code ? deck.set_code.slice(0,3).toUpperCase() : "—"}</span>
                      }
                    </div>
                    <div className="deck-list-body">
                      <div className="deck-list-name">
                        <strong>{deck.name}</strong>
                        {deck.commander && <span className="commander-badge">CMD</span>}
                        {deck.deck_origin === "precon" && <span className="deck-origin-badge precon">📦 Pré-con</span>}
                        {deck.deck_origin === "precon_modified" && <span className="deck-origin-badge precon-mod">✂ Pré-con mod.</span>}
                        {deck.deckbox_color && <span className="deckbox-color-badge deckbox-swatch-{deck.deckbox_color}" title={`Deckbox: ${deck.deckbox_color}`} style={{ background: deck.deckbox_color.startsWith("#") ? deck.deckbox_color : undefined }}>📦 {deck.deckbox_color}</span>}
                        <ColorPips colors={deck.colors} />
                      </div>
                      {deck.commanders?.length > 0 && (
                        <div className="deck-commanders-row">
                          {deck.commanders.map(cmd => (
                            <div key={cmd.id} className="deck-cmd-pill">
                              {cmd.image_url && <img src={cmd.image_url} alt={cmd.name} className="deck-cmd-pill-img" />}
                              <span className="deck-cmd-pill-name">👑 {cmd.name}</span>
                            </div>
                          ))}
                        </div>
                      )}
                      <div className="deck-list-meta">
                        {deck.set_code && <span className="deck-set-label">{deck.set_code.toUpperCase()}</span>}
                        <span className="total-badge">{deck.card_count} cartas</span>
                        {deck.estimated_value_usd > 0 && (
                          <span className="deck-value-badge">
                            ${deck.estimated_value_usd.toFixed(2)}
                            {usdToBrl ? <span className="deck-value-brl"> ≈R${Math.round(deck.estimated_value_usd * usdToBrl)}</span> : null}
                          </span>
                        )}
                        {deck.battle_total > 0 && (() => {
                          const rate = Math.round((deck.battle_wins / deck.battle_total) * 100);
                          const cls = rate >= 60 ? "wr-high" : rate >= 40 ? "wr-mid" : "wr-low";
                          return (
                            <span className={`win-rate-badge ${cls}`}>
                              {deck.battle_wins}V · {deck.battle_losses}D · {rate}%
                            </span>
                          );
                        })()}
                        {deck.description && <span className="deck-desc">{deck.description}</span>}
                      </div>
                    </div>
                    <div className="actions">
                      <button type="button" onClick={() => handleManageDeck(deck)}>Cartas</button>
                      <button type="button" onClick={() => setEditDeckModal({ ...deck })}>Editar</button>
                      <button type="button" className="danger" aria-label="Remover deck" onClick={() => handleDeckDelete(deck.id)}>✕</button>
                    </div>
                  </div>
                ))}
                {filteredDecks.length === 0 && decks.length > 0 && (
                  <p className="empty">Nenhum deck encontrado com esses filtros.</p>
                )}
                {decks.length === 0 && <p className="empty">Nenhum deck cadastrado.</p>}

                {/* Paginação da lista de decks */}
                {deckListTotalPages > 1 && (
                  <div className="deck-list-pagination">
                    <button
                      type="button"
                      className="page-btn"
                      disabled={deckListPage <= 1}
                      onClick={() => setDeckListPage(p => p - 1)}
                    >‹</button>
                    <span className="page-info">{deckListPage} / {deckListTotalPages}</span>
                    <button
                      type="button"
                      className="page-btn"
                      disabled={deckListPage >= deckListTotalPages}
                      onClick={() => setDeckListPage(p => p + 1)}
                    >›</button>
                  </div>
                )}

                {/* Decks desejados ainda não montados */}
                {deckWishList.filter(d => !d.acquired).length > 0 && (
                  <div className="deck-wish-in-decks">
                    <div className="deck-wish-in-decks-header">
                      <span className="deck-wish-in-decks-label">🎯 Em planejamento</span>
                      <span className="deck-wish-in-decks-count">{deckWishList.filter(d => !d.acquired).length}</span>
                    </div>
                    {deckWishList.filter(d => !d.acquired).map(deck => (
                      <div key={deck.id} className="deck-list-item deck-list-item-wish" style={{ '--deck-wish-border': 'rgba(125,211,252,0.25)' }}>
                        <div className="deck-list-icon">
                          <span className="set-icon-placeholder" style={{ color: '#7dd3fc' }}>🎯</span>
                        </div>
                        <div className="deck-list-body">
                          <div className="deck-list-name">
                            <strong>{deck.name}</strong>
                            <span className="deck-wish-planning-badge">Desejado</span>
                            {deck.colors && deck.colors.split(",").filter(Boolean).map(c => (
                              <img key={c} src={`/mana-icons/${MTG_CODE_TO_ICON[c] || "incolour"}.svg`} alt={c} style={{ width: 14, height: 14 }} />
                            ))}
                          </div>
                          <div className="deck-list-meta">
                            <span className="deck-set-label">{deck.format}</span>
                            {deck.note && <span className="deck-desc">{deck.note}</span>}
                          </div>
                        </div>
                        <div className="actions">
                          <button type="button" onClick={() => { setActiveTab("wishlist"); setWishlistSubTab("decks"); openDeckWishCards(deck); }}>Ver cartas</button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </section>
        )
      )}

      {/* ── ABA BATALHAS ── */}
      {activeTab === "battles" && (() => {
        const wins   = battles.filter(b => b.result === "win").length;
        const losses = battles.filter(b => b.result === "loss").length;
        const total  = battles.length;
        const rate   = total > 0 ? Math.round((wins / total) * 100) : 0;
        return (
          <div className="battles-page">

            {/* Stats */}
            <div className="battle-stats">
              <div className="bstat bstat-total">
                <span className="bstat-num">{total}</span>
                <span className="bstat-label">Batalhas</span>
              </div>
              <div className="bstat bstat-win">
                <span className="bstat-num">{wins}</span>
                <span className="bstat-label">⚔ Vitórias</span>
              </div>
              <div className="bstat bstat-loss">
                <span className="bstat-num">{losses}</span>
                <span className="bstat-label">💀 Derrotas</span>
              </div>
              <div className="bstat bstat-rate">
                <span className="bstat-num">{rate}%</span>
                <span className="bstat-label">Taxa de vitória</span>
              </div>
            </div>

            {/* ── Painel de estatísticas avançadas ── */}
            {battleStatsLoading && <div className="battle-stats-loading"><span className="eval-spinner">⚙</span> Calculando…</div>}
            {battleStats && battleStats.total > 0 && (() => {
              const bs = battleStats;
              const maxDeckTotal = Math.max(...(bs.by_deck||[]).map(d => d.total), 1);
              const maxMonth = Math.max(...(bs.by_month||[]).map(m => m.total), 1);
              return (
                <div className="bstats-panel">
                  {/* Win rate por deck */}
                  {bs.by_deck && bs.by_deck.length > 0 && (
                    <div className="bstats-block">
                      <h4 className="bstats-title">🗂 Win Rate por Deck</h4>
                      <div className="bstats-deck-list">
                        {bs.by_deck.slice(0,8).map(d => (
                          <div key={d.deck_name} className="bstats-deck-row">
                            <span className="bstats-deck-name" title={d.deck_name}>{d.deck_name || "Sem deck"}</span>
                            <div className="bstats-deck-bar-wrap">
                              <div className="bstats-deck-bar" style={{width: `${(d.total/maxDeckTotal)*100}%`}}>
                                <div className="bstats-deck-bar-win" style={{width: `${d.win_rate}%`}} />
                              </div>
                            </div>
                            <span className="bstats-deck-rate">{Math.round(d.win_rate)}%</span>
                            <span className="bstats-deck-count">{d.wins}/{d.total}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Evolução mensal */}
                  {bs.by_month && bs.by_month.length > 1 && (
                    <div className="bstats-block">
                      <h4 className="bstats-title">📅 Evolução Mensal</h4>
                      <div className="bstats-month-chart">
                        {bs.by_month.slice(-12).map(m => (
                          <div key={m.month} className="bstats-month-col">
                            <div className="bstats-month-bar-wrap">
                              <div className="bstats-month-bar-total" style={{height: `${(m.total/maxMonth)*100}%`}} />
                              <div className="bstats-month-bar-win" style={{height: `${(m.wins/maxMonth)*100}%`}} />
                            </div>
                            <span className="bstats-month-label">{m.month.slice(5)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Top adversários */}
                  {bs.top_opponents && bs.top_opponents.length > 0 && (
                    <div className="bstats-block">
                      <h4 className="bstats-title">🏆 Adversários Mais Derrotados</h4>
                      <div className="bstats-opponents">
                        {bs.top_opponents.map((op, i) => (
                          <div key={op.name} className="bstats-opponent-row">
                            <span className="bstats-opp-rank">#{i+1}</span>
                            <span className="bstats-opp-name">{op.name}</span>
                            <span className="bstats-opp-count">{op.losses}×</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            <div className="battles-grid">
              {/* Formulário */}
              <section className="card battle-form-card">
                <h2>Registrar Batalha</h2>
                <form onSubmit={handleBattleSubmit}>

                  {/* Resultado */}
                  <div className="result-toggle">
                    <button type="button"
                      className={`result-btn result-win${battleForm.result === "win" ? " active" : ""}`}
                      onClick={() => setBattleForm({ ...battleForm, result: "win" })}>
                      ⚔ Vitória
                    </button>
                    <button type="button"
                      className={`result-btn result-loss${battleForm.result === "loss" ? " active" : ""}`}
                      onClick={() => setBattleForm({ ...battleForm, result: "loss" })}>
                      💀 Derrota
                    </button>
                  </div>

                  <div className="battle-form-row">
                    <label>Nº de jogadores
                      <input type="number" min="2" max="8" value={battleForm.player_count}
                        onChange={e => {
                          const n = Math.max(2, Math.min(8, +e.target.value));
                          const opp = Array.from({ length: n - 1 }, (_, i) => battleForm.opponents[i] ?? "");
                          setBattleForm({ ...battleForm, player_count: n, opponents: opp });
                        }} />
                    </label>
                    <label>Formato
                      <select value={battleForm.game_style}
                        onChange={e => setBattleForm({ ...battleForm, game_style: e.target.value })}>
                        <option value="Commander">Commander</option>
                        <option value="1v1">1v1</option>
                        <option value="Draft">Draft</option>
                        <option value="Sealed">Sealed</option>
                        <option value="Cube">Cube</option>
                        <option value="Casual">Casual</option>
                      </select>
                    </label>
                  </div>

                  {/* Deck */}
                  <div className="deck-origin-toggle">
                    <button type="button"
                      className={`origin-btn${battleForm.deck_is_mine ? " active" : ""}`}
                      onClick={() => setBattleForm({ ...battleForm, deck_is_mine: true, deck_id: 0, deck_name: "" })}>
                      Meu deck
                    </button>
                    <button type="button"
                      className={`origin-btn${!battleForm.deck_is_mine ? " active" : ""}`}
                      onClick={() => setBattleForm({ ...battleForm, deck_is_mine: false, deck_id: 0, deck_name: "" })}>
                      Deck externo
                    </button>
                  </div>

                  <div className="opponents-list">
                    {battleForm.opponents.map((name, i) => (
                      <label key={i}>
                        Oponente {i + 1}
                        <input placeholder={`Nome do oponente ${i + 1}`} value={name}
                          onChange={e => {
                            const opp = [...battleForm.opponents];
                            opp[i] = e.target.value;
                            setBattleForm({ ...battleForm, opponents: opp });
                          }} />
                      </label>
                    ))}
                  </div>

                  {battleForm.deck_is_mine ? (
                    <label>Deck utilizado
                      <select value={battleForm.deck_id}
                        onChange={e => {
                          const id = +e.target.value;
                          const d = decks.find(d => d.id === id);
                          setBattleForm({ ...battleForm, deck_id: id, deck_name: d ? d.name : "" });
                        }}>
                        <option value={0}>— selecione —</option>
                        {decks.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                      </select>
                    </label>
                  ) : (
                    <label>Nome do deck externo
                      <input placeholder="Ex: Ur-Dragon precon" value={battleForm.deck_name}
                        onChange={e => setBattleForm({ ...battleForm, deck_name: e.target.value })} />
                    </label>
                  )}

                  <label>Observações
                    <textarea rows={2} placeholder="Opcional…" value={battleForm.notes}
                      onChange={e => setBattleForm({ ...battleForm, notes: e.target.value })} />
                  </label>

                  <button type="submit" className={`submit-battle${battleForm.result === "win" ? " win" : " loss"}`}>
                    {battleForm.result === "win" ? "⚔ Registrar Vitória" : "💀 Registrar Derrota"}
                  </button>
                </form>
              </section>

              {/* Lista */}
              <section className="card list-section">
                <div className="list-header">
                  <div className="list-header-top">
                    <h2>Histórico <span className="total-badge">{total}</span></h2>
                  </div>
                </div>
                <div className="list battles-list">
                  {battles.map(b => {
                    const isWin = b.result === "win";
                    const date = b.played_at ? new Date(b.played_at).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" }) : "";
                    return (
                      <div key={b.id} className={`battle-item ${isWin ? "battle-win" : "battle-loss"}`}>
                        <div className="battle-result-icon">{isWin ? "⚔" : "💀"}</div>
                        <div className="battle-info">
                          <div className="battle-main">
                            <strong className="battle-deck-name">{b.deck_name || "—"}</strong>
                            {!b.deck_is_mine && <span className="ext-badge">externo</span>}
                            <span className={`battle-result-label ${isWin ? "lbl-win" : "lbl-loss"}`}>
                              {isWin ? "VITÓRIA" : "DERROTA"}
                            </span>
                          </div>
                          <div className="battle-sub">
                            {b.opponents?.filter(Boolean).length > 0 && (
                              <span>vs <em>{b.opponents.filter(Boolean).join(", ")}</em></span>
                            )}
                            {b.game_style && <span className="battle-tag">{b.game_style}</span>}
                            {b.player_count > 0 && <span className="battle-tag">{b.player_count}p</span>}
                            {date && <span className="battle-date">{date}</span>}
                          </div>
                          {b.notes && <div className="battle-notes">{b.notes}</div>}
                        </div>
                        <button type="button" className="danger battle-del" aria-label="Remover batalha" onClick={() => handleBattleDelete(b.id)}>✕</button>
                      </div>
                    );
                  })}
                  {battles.length === 0 && <p className="empty">Nenhuma batalha registrada ainda.</p>}
                </div>
              </section>
            </div>
          </div>
        );
      })()}

      {/* ── ABA DESEJADOS ── */}
      {activeTab === "wishlist" && (
        <>
          <div className="wishlist-page">
            {/* ── Página de cartas de um deck desejado ── */}
            {deckWishCardsFor && (
              <>
                {/* Header com volta */}
                <div className="deck-detail-header">
                  <button type="button" className="deck-detail-back" onClick={closeDeckWishCards}>
                    ← Voltar
                  </button>
                  <div className="deck-detail-title">
                    <div className="deck-detail-title-row">
                      <h2>{deckWishCardsFor.name}</h2>
                      {deckWishCardsFor.colors && (
                        <div className="deck-detail-colors">
                          {deckWishCardsFor.colors.split(",").filter(Boolean).map(c => (
                            <img key={c} src={`/mana-icons/${MTG_CODE_TO_ICON[c] || "incolour"}.svg`} alt={c} className="deck-detail-color-icon" />
                          ))}
                        </div>
                      )}
                    </div>
                    <span className="deck-wish-format">{deckWishCardsFor.format}</span>
                    {deckWishCardsFor.note && <span className="deck-detail-note">"{deckWishCardsFor.note}"</span>}
                  </div>
                  <div className="deck-detail-count">
                    <span className="total-badge">{deckWishCards.length} carta{deckWishCards.length !== 1 ? "s" : ""}</span>
                    <button type="button" className="deck-list-import-btn" onClick={() => { setShowDeckImportModal(true); setDeckImportResult(null); setDeckImportText(""); }}>
                      📥 Importar lista
                    </button>
                    {deckWishCards.length > 0 && (
                      <button type="button" className="deck-list-copy-btn" onClick={copyDeckList}>
                        {deckListCopied ? "✓ Copiado!" : "📋 Copiar lista"}
                      </button>
                    )}
                  </div>
                </div>

                {/* Busca por nome */}
                <form className="deck-card-search-form" onSubmit={handleDeckCardSearch}>
                  <div className="deck-card-search-row">
                    <input
                      autoFocus
                      placeholder="Nome da carta (ex: Lightning Bolt, Counterspell…)"
                      value={deckCardSearchQuery}
                      onChange={e => { setDeckCardSearchQuery(e.target.value); setDeckCardSearchDone(false); setDeckCardSearchResults([]); setDeckCardSelectedCard(null); }}
                    />
                    <button type="submit" className="deck-card-search-btn" disabled={deckCardSearchLoading || !deckCardSearchQuery.trim()}>
                      {deckCardSearchLoading ? "Buscando…" : "Buscar"}
                    </button>
                  </div>
                  {deckCardError && <p className="form-error">{deckCardError}</p>}
                </form>

                {/* Resultados da busca */}
                {deckCardSearchDone && deckCardSearchResults.length === 0 && (
                  <p className="empty" style={{ textAlign: "center", marginTop: 16 }}>Nenhuma carta encontrada para "{deckCardSearchQuery}".</p>
                )}

                {deckCardSearchResults.length > 0 && (
                  <div className="deck-card-search-results">
                    <p className="deck-card-search-count">{deckCardSearchResults.length} versão{deckCardSearchResults.length !== 1 ? "ões" : ""} encontrada{deckCardSearchResults.length !== 1 ? "s" : ""}</p>
                    <div className="deck-card-search-grid">
                      {deckCardSearchResults.map(card => {
                        const isSelected = deckCardSelectedCard?.id === card.id;
                        return (
                          <div
                            key={card.id}
                            className={`deck-card-result${isSelected ? " selected" : ""}`}
                            role="button"
                            tabIndex={0}
                            onClick={() => { setDeckCardSelectedCard(isSelected ? null : card); setDeckCardFoil(false); setDeckCardError(""); }}
                            onKeyDown={e => e.key === "Enter" && (setDeckCardSelectedCard(isSelected ? null : card))}
                          >
                            {card.image_url ? (
                              <img src={card.image_url} alt={card.name} className="deck-card-result-img" loading="lazy" />
                            ) : (
                              <div className="deck-card-result-placeholder">{card.set}</div>
                            )}
                            <div className="deck-card-result-info">
                              <span className="deck-card-result-set">{card.set_name}</span>
                              <span className="deck-card-result-num">#{card.number}</span>
                            </div>
                            {isSelected && (
                              <div className="deck-card-result-action" onClick={e => e.stopPropagation()}>
                                <label className="checkbox-label">
                                  <input type="checkbox" checked={deckCardFoil} onChange={e => setDeckCardFoil(e.target.checked)} />
                                  ✦ Foil
                                </label>
                                <button
                                  type="button"
                                  className="wishlist-btn-acquire"
                                  disabled={deckCardSubmitting}
                                  onClick={handleAddSelectedDeckCard}
                                >
                                  {deckCardSubmitting ? "Adicionando…" : "+ Adicionar"}
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Cartas agrupadas por tipo */}
                {deckWishCardsLoading ? (
                  <p className="empty">Carregando…</p>
                ) : deckWishCards.length === 0 ? (
                  <div className="wishlist-empty">
                    <span className="wishlist-empty-icon">🃏</span>
                    <p>Nenhuma carta adicionada ainda.</p>
                    <p className="wishlist-empty-sub">Use o formulário acima para buscar cartas na Scryfall.</p>
                  </div>
                ) : (() => {
                  const groups = buildWishCardGroups(deckWishCards);
                  return (
                    <div className="deck-type-sections">
                      {WISH_CARD_TYPE_ORDER.map(type => {
                        const group = groups[type];
                        if (!group || group.length === 0) return null;
                        return (
                          <div key={type} className="deck-type-group">
                            <div className="deck-type-divider">
                              <span className="deck-type-label">{type}</span>
                              <span className="deck-type-count">{group.length}</span>
                              {group.some(c => c.acquired) && (
                                <span className="deck-type-acquired-count">{group.filter(c => c.acquired).length} ✓</span>
                              )}
                            </div>
                            <div className="deck-detail-grid">
                              {group.map(card => (
                                <div
                                  key={card.id}
                                  className={`deck-detail-card${card.acquired ? " deck-detail-card-acquired" : ""}`}
                                  role="button"
                                  tabIndex={0}
                                  onClick={() => setDeckCardDetail(card)}
                                  onKeyDown={e => e.key === "Enter" && setDeckCardDetail(card)}
                                >
                                  {card.image_uri ? (
                                    <img src={card.image_uri} alt={card.name} className="deck-detail-card-img" loading="lazy" />
                                  ) : (
                                    <div className="deck-detail-card-placeholder">{card.set_code}</div>
                                  )}
                                  {card.acquired && <div className="deck-detail-card-acquired-badge">✓</div>}
                                  <div className="deck-detail-card-footer">
                                    <span className="deck-detail-card-name">{card.printed_name || card.name}</span>
                                    <span className="deck-detail-card-set">{card.set_code} #{card.collection_number}{card.foil ? " ✦" : ""}</span>
                                  </div>
                                  <div className="deck-detail-card-actions" onClick={e => e.stopPropagation()}>
                                    <button
                                      type="button"
                                      className={`deck-detail-card-check${card.acquired ? " checked" : ""}`}
                                      aria-label={card.acquired ? "Desmarcar adquirida" : "Marcar como adquirida"}
                                      onClick={() => card.acquired ? handleToggleDeckCardAcquired(card.id) : handleAcquireDeckCard(card.id)}
                                    >{card.acquired ? "✓" : "○"}</button>
                                    <button
                                      type="button"
                                      className="deck-detail-card-del"
                                      aria-label="Remover"
                                      onClick={() => handleDeleteDeckCard(card.id)}
                                    >✕</button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}

                {/* Modal de importação de lista */}
                {showDeckImportModal && (
                  <div className="modal-overlay" onClick={() => !deckImportLoading && setShowDeckImportModal(false)}>
                    <div role="dialog" aria-modal="true" className="modal deck-import-modal" onClick={e => e.stopPropagation()}>
                      <button className="modal-close" aria-label="Fechar" onClick={() => !deckImportLoading && setShowDeckImportModal(false)} disabled={deckImportLoading}>✕</button>
                      <h3 className="deck-import-title">📥 Importar lista de cartas</h3>
                      {!deckImportResult ? (
                        <form onSubmit={handleDeckImport} className="deck-import-form">
                          <p className="deck-import-hint">
                            Cole uma lista no formato padrão, uma carta por linha:<br />
                            <code>1 Command Tower</code><br />
                            <code>2 Forest</code>
                          </p>
                          <textarea
                            className="deck-import-textarea"
                            placeholder={"1 Command Tower\n1 Arcane Signet\n2 Forest\n..."}
                            value={deckImportText}
                            onChange={e => setDeckImportText(e.target.value)}
                            rows={12}
                            disabled={deckImportLoading}
                          />
                          <button
                            type="submit"
                            className="deck-import-submit"
                            disabled={deckImportLoading || !deckImportText.trim()}
                          >
                            {deckImportLoading ? "⏳ Importando… pode levar alguns segundos" : "Importar"}
                          </button>
                        </form>
                      ) : (
                        <div className="deck-import-result">
                          {deckImportResult.error ? (
                            <p className="deck-import-error">Erro: {deckImportResult.error}</p>
                          ) : (
                            <p className="deck-import-success">✓ {deckImportResult.added} carta{deckImportResult.added !== 1 ? "s" : ""} adicionada{deckImportResult.added !== 1 ? "s" : ""}!</p>
                          )}
                          {deckImportResult.skipped && deckImportResult.skipped.length > 0 && (
                            <div className="deck-import-skipped">
                              <p>Não encontradas ({deckImportResult.skipped.length}):</p>
                              <ul>{deckImportResult.skipped.map((n, i) => <li key={i}>{n}</li>)}</ul>
                            </div>
                          )}
                          <div className="deck-import-actions">
                            <button type="button" className="deck-import-again" onClick={() => { setDeckImportResult(null); setDeckImportText(""); }}>
                              Importar outra lista
                            </button>
                            <button type="button" className="deck-import-close" onClick={() => setShowDeckImportModal(false)}>
                              Fechar
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Overlay de detalhe da carta */}
                {deckCardDetail && (
                  <div className="modal-overlay" onClick={() => setDeckCardDetail(null)}>
                    <div role="dialog" aria-modal="true" className="modal wishlist-modal" onClick={e => e.stopPropagation()}>
                      <button className="modal-close" aria-label="Fechar" onClick={() => setDeckCardDetail(null)}>✕</button>
                      {deckCardDetail.image_uri && (
                        <img src={deckCardDetail.image_uri} alt={deckCardDetail.name} className="wishlist-modal-img" />
                      )}
                      <div className="wishlist-modal-body">
                        <h2 className="wishlist-modal-name">
                          {deckCardDetail.printed_name || deckCardDetail.name}
                          {deckCardDetail.foil && <span className="wishlist-badge-foil">✦ Foil</span>}
                        </h2>
                        {deckCardDetail.printed_name && deckCardDetail.printed_name !== deckCardDetail.name && (
                          <p className="wishlist-modal-en-name">{deckCardDetail.name}</p>
                        )}
                        <div className="wishlist-modal-meta">
                          <span>{deckCardDetail.set_code} #{deckCardDetail.collection_number}</span>
                        </div>
                        {deckCardDetail.note && (
                          <blockquote className="wishlist-modal-reason">"{deckCardDetail.note}"</blockquote>
                        )}
                      </div>
                      <div className="modal-actions">
                        <button type="button" className="danger" onClick={() => { handleDeleteDeckCard(deckCardDetail.id); setDeckCardDetail(null); }}>
                          Remover
                        </button>
                        <button type="button" onClick={() => setDeckCardDetail(null)}>Fechar</button>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}

            {/* ── Vista normal: sub-navegação + listas ── */}
            {!deckWishCardsFor && (
            <>
            <div className="wish-subnav">
              <button
                type="button"
                className={`wish-subnav-btn${wishlistSubTab === "cards" ? " active" : ""}`}
                onClick={() => setWishlistSubTab("cards")}
              >
                🃏 Cartas
                <span className="wish-subnav-count">{wishlistItems.filter(i => !i.acquired).length}</span>
              </button>
              <button
                type="button"
                className={`wish-subnav-btn${wishlistSubTab === "decks" ? " active" : ""}`}
                onClick={() => setWishlistSubTab("decks")}
              >
                🎯 Decks
                <span className="wish-subnav-count">{deckWishList.filter(d => !d.acquired).length}</span>
              </button>
            </div>

            {/* ── Sub-aba: Cartas Desejadas ── */}
            {wishlistSubTab === "cards" && (
              <>
                <div className="wishlist-page-header">
                  <div className="wishlist-page-title">
                    <h2>
                      Cartas Desejadas
                      <span className="total-badge">{wishlistItems.filter(i => !i.acquired).length}</span>
                      {wishlistItems.filter(i => i.acquired).length > 0 && (
                        <span className="unique-badge">{wishlistItems.filter(i => i.acquired).length} adquiridas</span>
                      )}
                    </h2>
                  </div>
                  <div className="wishlist-page-actions">
                    {wishlistItems.some(i => i.acquired) && (
                      <button type="button" className="wishlist-toggle-acquired" onClick={() => setWishlistShowAcquired(v => !v)}>
                        {wishlistShowAcquired ? "Ocultar adquiridas" : "Mostrar adquiridas"}
                      </button>
                    )}
                    <button type="button" className="wishlist-add-btn" onClick={() => { setWishlistForm(EMPTY_WISHLIST_FORM); setWishlistError(""); setShowWishlistAdd(true); }}>
                      + Adicionar Carta
                    </button>
                  </div>
                </div>

                {wishlistItems.filter(i => wishlistShowAcquired || !i.acquired).length === 0 ? (
                  <div className="wishlist-empty">
                    <span className="wishlist-empty-icon">🃏</span>
                    <p>Nenhuma carta desejada ainda.</p>
                    <p className="wishlist-empty-sub">Clique em <strong>+ Adicionar Carta</strong> para buscar na Scryfall.</p>
                  </div>
                ) : (
                  <div className="wishlist-grid">
                    {wishlistItems.filter(i => wishlistShowAcquired || !i.acquired).map(item => (
                      <div
                        key={item.id}
                        className={`wishlist-card${item.acquired ? " wishlist-acquired" : ""}`}
                        role="button"
                        tabIndex={0}
                        onClick={() => setWishlistDetail(item)}
                        onKeyDown={e => e.key === "Enter" && setWishlistDetail(item)}
                      >
                        {item.image_uri ? (
                          <div className="wishlist-card-img-wrap">
                            <img src={item.image_uri} alt={item.name || item.set_code} className="wishlist-card-img" loading="lazy" />
                          </div>
                        ) : (
                          <div className="wishlist-card-img-placeholder"><span>{item.set_code || "?"}</span></div>
                        )}
                        <div className="wishlist-card-body">
                          <div className="wishlist-card-name">
                            <span className="wishlist-card-name-text">
                              {item.printed_name || item.name || `${item.set_code} #${item.collection_number}`}
                            </span>
                            <div className="wishlist-card-badges">
                              {item.foil && <span className="wishlist-badge-foil">✦ Foil</span>}
                              {item.acquired && <span className="wishlist-badge-acquired">✓</span>}
                            </div>
                          </div>
                          <div className="wishlist-card-meta">
                            <span className="wishlist-meta-set">{item.set_code} #{item.collection_number}</span>
                            {item.rarity && <span className={`rarity r-${item.rarity.toLowerCase()}`}>{item.rarity}</span>}
                          </div>
                          {item.artist && <div className="wishlist-card-artist">🎨 {item.artist}</div>}
                          {(item.price_usd > 0 || item.price_usd_foil > 0) && (
                            <div className="wishlist-card-price">
                              {item.price_usd > 0 && <span>${item.price_usd.toFixed(2)}</span>}
                              {item.price_usd_foil > 0 && <span className="wishlist-price-foil">Foil ${item.price_usd_foil.toFixed(2)}</span>}
                            </div>
                          )}
                          {item.reason && <div className="wishlist-card-reason">"{item.reason}"</div>}
                          <div className="wishlist-card-actions" onClick={e => e.stopPropagation()}>
                            {!item.acquired && (
                              <button type="button" className="wishlist-btn-acquire" onClick={() => { setWishlistAcquireFor(item); setWishlistAcquireForm(EMPTY_ACQUIRE_FORM); }}>
                                Adquirir
                              </button>
                            )}
                            <button type="button" className="danger wishlist-btn-remove" aria-label="Remover" onClick={() => handleWishlistDelete(item.id)}>✕</button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* ── Cartas de Decks Desejados ── */}
                {deckWishAllCards.length > 0 && (() => {
                  const deckIds = [...new Set(deckWishAllCards.map(e => e.deck.id))];
                  const notAcquiredTotal = deckWishAllCards.filter(e => !e.card.acquired).length;
                  return (
                    <div className="deck-wish-cards-in-wishlist">
                      <div className="deck-wish-cards-wl-header">
                        <span className="deck-wish-cards-wl-label">Cartas de Decks Planejados</span>
                        <span className="deck-wish-cards-wl-count">{notAcquiredTotal} pendentes · {deckIds.length} deck{deckIds.length !== 1 ? "s" : ""}</span>
                      </div>
                      {deckIds.map(deckId => {
                        const deckEntries = deckWishAllCards.filter(e => e.deck.id === deckId);
                        const deckInfo = deckEntries[0]?.deck;
                        const pendingCount = deckEntries.filter(e => !e.card.acquired).length;
                        return (
                          <div key={deckId} className="deck-wish-cards-wl-group">
                            <div className="deck-wish-cards-wl-group-header">
                              <span className="deck-wish-cards-wl-deck-name">{deckInfo?.name}</span>
                              {deckInfo?.format && <span className="deck-wish-format">{deckInfo.format}</span>}
                              <span className="deck-wish-cards-wl-pending">{pendingCount} pendente{pendingCount !== 1 ? "s" : ""}</span>
                              <button
                                type="button"
                                className="deck-wish-cards-wl-open-btn"
                                onClick={() => { setWishlistSubTab("decks"); const deck = deckWishList.find(d => d.id === deckId); if (deck) openDeckWishCards(deck); }}
                              >
                                Ver deck →
                              </button>
                            </div>
                            <div className="wishlist-grid deck-wish-cards-wl-grid">
                              {deckEntries.map(({ card }) => (
                                <div
                                  key={card.id}
                                  className={`wishlist-card deck-wish-card-item${card.acquired ? " wishlist-acquired" : ""}`}
                                >
                                  {card.image_uri ? (
                                    <div className="wishlist-card-img-wrap">
                                      <img src={card.image_uri} alt={card.name} className="wishlist-card-img" loading="lazy" />
                                    </div>
                                  ) : (
                                    <div className="wishlist-card-img-placeholder"><span>{card.set_code || "?"}</span></div>
                                  )}
                                  <div className="wishlist-card-body">
                                    <div className="wishlist-card-name">
                                      <span className="wishlist-card-name-text">{card.printed_name || card.name}</span>
                                      {card.acquired && <span className="wishlist-badge-acquired">✓</span>}
                                    </div>
                                    <div className="wishlist-card-meta">
                                      <span className="wishlist-meta-set">{card.set_code} #{card.collection_number}</span>
                                      {card.card_type && <span className="deck-wish-card-type">{card.card_type}</span>}
                                    </div>
                                    <div className="wishlist-card-actions" onClick={e => e.stopPropagation()}>
                                      <button
                                        type="button"
                                        className={card.acquired ? "wishlist-btn-acquire acquired" : "wishlist-btn-acquire"}
                                        onClick={() => card.acquired ? handleToggleDeckCardAcquired(card.id, deckId) : handleAcquireDeckCard(card.id, deckId)}
                                      >
                                        {card.acquired ? "✓ Adquirida" : "Marcar"}
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </>
            )}

            {/* ── Sub-aba: Decks Desejados ── */}
            {wishlistSubTab === "decks" && (
              <>
                <div className="wishlist-page-header">
                  <div className="wishlist-page-title">
                    <h2>
                      Decks Desejados
                      <span className="total-badge">{deckWishList.filter(d => !d.acquired).length}</span>
                      {deckWishList.filter(d => d.acquired).length > 0 && (
                        <span className="unique-badge">{deckWishList.filter(d => d.acquired).length} montados</span>
                      )}
                    </h2>
                  </div>
                  <div className="wishlist-page-actions">
                    {deckWishList.some(d => d.acquired) && (
                      <button type="button" className="wishlist-toggle-acquired" onClick={() => setDeckWishShowAcquired(v => !v)}>
                        {deckWishShowAcquired ? "Ocultar montados" : "Mostrar montados"}
                      </button>
                    )}
                    <button type="button" className="wishlist-add-btn" onClick={() => { setDeckWishForm(EMPTY_DECK_WISH_FORM); setDeckWishError(""); setShowDeckWishAdd(true); }}>
                      + Novo Deck
                    </button>
                  </div>
                </div>

                {deckWishList.filter(d => deckWishShowAcquired || !d.acquired).length === 0 ? (
                  <div className="wishlist-empty">
                    <span className="wishlist-empty-icon">🎯</span>
                    <p>Nenhum deck desejado ainda.</p>
                    <p className="wishlist-empty-sub">Clique em <strong>+ Novo Deck</strong> para adicionar um deck que você quer montar.</p>
                  </div>
                ) : (
                  <div className="deck-wish-list">
                    {deckWishList.filter(d => deckWishShowAcquired || !d.acquired).map(deck => (
                      <div key={deck.id} className={`deck-wish-item${deck.acquired ? " deck-wish-acquired" : ""}`}>
                        <div className="deck-wish-colors">
                          {deck.colors ? deck.colors.split(",").filter(Boolean).map(c => (
                            <img key={c} src={`/mana-icons/${MTG_CODE_TO_ICON[c] || "incolour"}.svg`} alt={c} className="color-icon" />
                          )) : <span className="deck-wish-no-color">—</span>}
                        </div>
                        <div className="deck-wish-info">
                          <div className="deck-wish-name">
                            {deck.name}
                            {deck.acquired && <span className="deck-wish-badge-done">✓ Montado</span>}
                          </div>
                          <div className="deck-wish-meta">
                            <span className="deck-wish-format">{deck.format}</span>
                          </div>
                          {deck.note && <div className="deck-wish-note">"{deck.note}"</div>}
                        </div>
                        <div className="deck-wish-actions">
                          <button type="button" className="deck-wish-cards-btn" onClick={() => openDeckWishCards(deck)}>
                            🃏 Cartas
                          </button>
                          {!deck.acquired && (
                            <button type="button" className="wishlist-btn-acquire" onClick={() => handleDeckWishAcquire(deck.id)}>
                              ✓ Montei
                            </button>
                          )}
                          <button type="button" className="danger" aria-label="Remover" onClick={() => handleDeckWishDelete(deck.id)}>✕</button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
            </>
            )}
          </div>

          {/* Modal — Adicionar Carta */}
          {showWishlistAdd && (
            <div className="modal-overlay" onClick={() => setShowWishlistAdd(false)}>
              <div role="dialog" aria-modal="true" className="modal quick-add-modal wishlist-add-modal" onClick={e => e.stopPropagation()}>
                <button className="modal-close" aria-label="Fechar" onClick={() => setShowWishlistAdd(false)}>✕</button>
                <h2>🃏 Adicionar Carta</h2>
                <p className="quick-add-hint">Informe a sigla e o número para buscar na Scryfall.</p>
                <form className="quick-add-form" onSubmit={handleWishlistCreate}>
                  <div className="qa-row-2col">
                    <label>
                      Sigla *
                      <input required autoFocus placeholder="KLD, BRO…" value={wishlistForm.set_code}
                        style={{ textTransform: "uppercase" }}
                        onChange={e => setWishlistForm({ ...wishlistForm, set_code: e.target.value.toUpperCase().trim() })}
                      />
                    </label>
                    <label>
                      Número *
                      <input required placeholder="017, 253a" value={wishlistForm.collection_number}
                        onChange={e => setWishlistForm({ ...wishlistForm, collection_number: e.target.value.trim() })}
                      />
                    </label>
                  </div>
                  <label className="checkbox-label">
                    <input type="checkbox" checked={wishlistForm.foil} onChange={e => setWishlistForm({ ...wishlistForm, foil: e.target.checked })} />
                    ✦ Foil
                  </label>
                  <label>
                    Motivo <span className="field-optional">(opcional)</span>
                    <textarea rows={2} placeholder="Por que você quer essa carta?" value={wishlistForm.reason}
                      onChange={e => setWishlistForm({ ...wishlistForm, reason: e.target.value })}
                    />
                  </label>
                  {wishlistError && <p className="form-error">{wishlistError}</p>}
                  <button type="submit" className="wishlist-submit-btn" disabled={wishlistSubmitting}>
                    {wishlistSubmitting ? "Buscando na Scryfall…" : "Buscar e Adicionar →"}
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* Modal — Detalhes da carta */}
          {wishlistDetail && (
            <div className="modal-overlay" onClick={() => setWishlistDetail(null)}>
              <div role="dialog" aria-modal="true" className="modal wishlist-modal" onClick={e => e.stopPropagation()}>
                <button className="modal-close" aria-label="Fechar" onClick={() => setWishlistDetail(null)}>✕</button>
                {wishlistDetail.image_uri && <img src={wishlistDetail.image_uri} alt={wishlistDetail.name} className="wishlist-modal-img" />}
                <div className="wishlist-modal-body">
                  <h2 className="wishlist-modal-name">
                    {wishlistDetail.printed_name || wishlistDetail.name || `${wishlistDetail.set_code} #${wishlistDetail.collection_number}`}
                    {wishlistDetail.foil && <span className="wishlist-badge-foil">✦ Foil</span>}
                  </h2>
                  {wishlistDetail.printed_name && wishlistDetail.name && wishlistDetail.printed_name !== wishlistDetail.name && (
                    <p className="wishlist-modal-en-name">{wishlistDetail.name}</p>
                  )}
                  <div className="wishlist-modal-meta">
                    <span>{wishlistDetail.set_code} #{wishlistDetail.collection_number}</span>
                    {wishlistDetail.rarity && <span className={`rarity r-${wishlistDetail.rarity.toLowerCase()}`}>{wishlistDetail.rarity}</span>}
                  </div>
                  {wishlistDetail.artist && <p className="wishlist-modal-artist">🎨 {wishlistDetail.artist}</p>}
                  {(wishlistDetail.price_usd > 0 || wishlistDetail.price_usd_foil > 0) && (
                    <div className="wishlist-modal-prices">
                      {wishlistDetail.price_usd > 0 && <span>Normal: <strong>${wishlistDetail.price_usd.toFixed(2)}</strong></span>}
                      {wishlistDetail.price_usd_foil > 0 && <span>Foil: <strong>${wishlistDetail.price_usd_foil.toFixed(2)}</strong></span>}
                    </div>
                  )}
                  {wishlistDetail.reason && <blockquote className="wishlist-modal-reason">"{wishlistDetail.reason}"</blockquote>}
                  {wishlistDetail.acquired && <p className="wishlist-acquired-label">✓ Carta já adquirida e na coleção</p>}
                </div>
                <div className="modal-actions">
                  {!wishlistDetail.acquired && (
                    <button type="button" className="wishlist-btn-acquire" onClick={() => { setWishlistAcquireFor(wishlistDetail); setWishlistAcquireForm(EMPTY_ACQUIRE_FORM); setWishlistDetail(null); }}>
                      + Adquirir
                    </button>
                  )}
                  <button type="button" className="danger" onClick={() => handleWishlistDelete(wishlistDetail.id)}>Remover</button>
                  <button type="button" onClick={() => setWishlistDetail(null)}>Fechar</button>
                </div>
              </div>
            </div>
          )}

          {/* Modal — Aquisição de carta */}
          {wishlistAcquireFor && (
            <div className="modal-overlay" onClick={() => setWishlistAcquireFor(null)}>
              <div role="dialog" aria-modal="true" className="modal wishlist-acquire-modal" onClick={e => e.stopPropagation()}>
                <button className="modal-close" aria-label="Fechar" onClick={() => setWishlistAcquireFor(null)}>✕</button>
                <h2>Adquirir Carta</h2>
                <p className="wishlist-acquire-card-name">
                  {wishlistAcquireFor.printed_name || wishlistAcquireFor.name || `${wishlistAcquireFor.set_code} #${wishlistAcquireFor.collection_number}`}
                  {wishlistAcquireFor.foil && <span className="wishlist-badge-foil">✦ Foil</span>}
                </p>
                <form className="form" onSubmit={handleWishlistAcquire}>
                  <label>
                    Deck
                    <select value={wishlistAcquireForm.deck_id} onChange={e => setWishlistAcquireForm({ ...wishlistAcquireForm, deck_id: +e.target.value })}>
                      <option value={0}>— Sem deck —</option>
                      {decks.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                  </label>
                  <label>
                    Condição
                    <select value={wishlistAcquireForm.condition} onChange={e => setWishlistAcquireForm({ ...wishlistAcquireForm, condition: e.target.value })}>
                      <option value="mint">Mint</option>
                      <option value="near_mint">Near Mint</option>
                      <option value="played">Played</option>
                      <option value="damaged">Damaged</option>
                    </select>
                  </label>
                  <label className="checkbox-label">
                    <input type="checkbox" checked={wishlistAcquireForm.commander} onChange={e => setWishlistAcquireForm({ ...wishlistAcquireForm, commander: e.target.checked })} />
                    É comandante do deck
                  </label>
                  {wishlistError && <p className="form-error">{wishlistError}</p>}
                  <div className="modal-actions">
                    <button type="button" onClick={() => setWishlistAcquireFor(null)} disabled={wishlistAcquiring}>Cancelar</button>
                    <button type="submit" className="wishlist-btn-acquire" disabled={wishlistAcquiring}>
                      {wishlistAcquiring ? "Salvando…" : "Confirmar Aquisição"}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Modal — Novo Deck Desejado */}
          {showDeckWishAdd && (
            <div className="modal-overlay" onClick={() => setShowDeckWishAdd(false)}>
              <div role="dialog" aria-modal="true" className="modal deck-wish-modal" onClick={e => e.stopPropagation()}>
                <button className="modal-close" aria-label="Fechar" onClick={() => setShowDeckWishAdd(false)}>✕</button>
                <h2>🎯 Novo Deck Desejado</h2>
                <form className="form" onSubmit={handleDeckWishCreate}>
                  <label>
                    Nome do Deck *
                    <input required autoFocus placeholder="ex: Gruul Aggro, Azorius Control…"
                      value={deckWishForm.name} onChange={e => setDeckWishForm({ ...deckWishForm, name: e.target.value })} />
                  </label>
                  <label>
                    Formato
                    <select value={deckWishForm.format} onChange={e => setDeckWishForm({ ...deckWishForm, format: e.target.value })}>
                      <option value="Commander">Commander</option>
                      <option value="Standard">Standard</option>
                      <option value="Modern">Modern</option>
                      <option value="Pioneer">Pioneer</option>
                      <option value="Legacy">Legacy</option>
                      <option value="Pauper">Pauper</option>
                      <option value="Draft">Draft</option>
                    </select>
                  </label>
                  <div>
                    <span className="form-label-text">Cores</span>
                    <div className="deck-wish-color-picker">
                      {[["W","Branco"],["U","Azul"],["B","Preto"],["R","Vermelho"],["G","Verde"],["C","Incolor"]].map(([code, label]) => {
                        const selected = deckWishForm.colors.split(",").filter(Boolean).includes(code);
                        return (
                          <button key={code} type="button" title={label}
                            className={`deck-wish-color-btn${selected ? " selected" : ""}`}
                            onClick={() => {
                              const cur = deckWishForm.colors.split(",").filter(Boolean);
                              const next = selected ? cur.filter(c => c !== code) : [...cur, code];
                              setDeckWishForm({ ...deckWishForm, colors: next.join(",") });
                            }}
                          >
                            <img src={`/mana-icons/${MTG_CODE_TO_ICON[code] || "incolour"}.svg`} alt={code} className="color-icon" />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <label>
                    Observação <span className="field-optional">(opcional)</span>
                    <textarea rows={2} placeholder="Por que você quer montar esse deck?" value={deckWishForm.note}
                      onChange={e => setDeckWishForm({ ...deckWishForm, note: e.target.value })} />
                  </label>
                  {deckWishError && <p className="form-error">{deckWishError}</p>}
                  <button type="submit" className="wishlist-submit-btn" disabled={deckWishSubmitting}>
                    {deckWishSubmitting ? "Salvando…" : "Adicionar à Lista →"}
                  </button>
                </form>
              </div>
            </div>
          )}
        </>
      )}

      {/* ── ABA TOKENS ── */}
      {activeTab === "tokens" && (
        <div className="tokens-page">
          <div className="tokens-page-header">
            <h2>Tokens <span className="total-badge">{tokenList.length}</span></h2>
            <button type="button" className="token-add-btn" onClick={() => { setTokenAddModal(true); setTokenPreviewFront(null); setTokenPreviewBack(null); setTokenForm(EMPTY_TOKEN_FORM); setTokenSearchError(""); }}>
              ＋ Adicionar Token
            </button>
          </div>

          {tokenList.length === 0 ? (
            <p className="empty">Nenhum token cadastrado. Clique em "Adicionar Token" para buscar na Scryfall.</p>
          ) : (
            <div className="tokens-grid">
              {tokenList.map(tok => (
                <div key={tok.id} className={`token-card${tok.foil ? " token-foil" : ""}${tok.double_faced ? " token-dfc" : ""}`}
                  onClick={() => setTokenDetail(tok)} role="button" tabIndex={0} onKeyDown={e => e.key === "Enter" && setTokenDetail(tok)}>
                  <div className={`token-images${tok.double_faced && tok.back_image_url ? " token-images-dfc" : ""}`}>
                    {tok.image_url
                      ? <img src={tok.image_url} alt={tok.name} className="token-img" loading="lazy" />
                      : <div className="token-img-placeholder">?</div>
                    }
                    {tok.double_faced && tok.back_image_url && (
                      <img src={tok.back_image_url} alt={tok.back_name || tok.name} className="token-img" loading="lazy" />
                    )}
                  </div>
                  <div className="token-body">
                    <div className="token-name">
                      {tok.name}
                      {tok.double_faced && tok.back_name && tok.back_name !== tok.name && (
                        <span className="token-dfc-sep"> ↔ {tok.back_name}</span>
                      )}
                    </div>
                    <div className="token-type">{tok.type_line}</div>
                    {tok.power && <div className="token-pt">{tok.power}/{tok.toughness}</div>}
                    <div className="token-meta">
                      <span className="token-set">{tok.set_code} #{tok.collection_number}</span>
                      {tok.double_faced && <span className="token-dfc-badge">↔</span>}
                      {tok.foil && <span className="token-foil-badge">✦</span>}
                    </div>
                    <div className="token-qty-row" onClick={e => e.stopPropagation()}>
                      <button type="button" className="token-qty-btn" onClick={() => handleTokenQuantityChange(tok, -1)}>−</button>
                      <span className="token-qty">×{tok.quantity}</span>
                      <button type="button" className="token-qty-btn" onClick={() => handleTokenQuantityChange(tok, +1)}>+</button>
                    </div>
                  </div>
                  <button type="button" className="token-delete-btn danger" aria-label="Remover token"
                    onClick={e => { e.stopPropagation(); handleTokenDelete(tok.id); }}>✕</button>
                </div>
              ))}
            </div>
          )}

          {/* Modal detalhe do token */}
          {tokenDetail && (
            <div className="modal-overlay" onClick={() => setTokenDetail(null)}>
              <div role="dialog" aria-modal="true" className="modal token-detail-modal" onClick={e => e.stopPropagation()}>
                <button className="modal-close" aria-label="Fechar" onClick={() => setTokenDetail(null)}>✕</button>
                <div className="token-detail-images">
                  {tokenDetail.image_url && (
                    <img src={tokenDetail.image_url} alt={tokenDetail.name} className="token-detail-img" />
                  )}
                  {tokenDetail.double_faced && tokenDetail.back_image_url && (
                    <img src={tokenDetail.back_image_url} alt={tokenDetail.back_name || tokenDetail.name} className="token-detail-img" />
                  )}
                </div>
                <div className="token-detail-body">
                  {/* Frente */}
                  <div className="token-detail-face">
                    {tokenDetail.double_faced && <div className="token-face-label">Frente</div>}
                    <h2 className="token-detail-name">{tokenDetail.name}</h2>
                    <div className="token-detail-type">{tokenDetail.type_line}</div>
                    {tokenDetail.power && (
                      <div className="token-detail-pt">{tokenDetail.power} / {tokenDetail.toughness}</div>
                    )}
                    {tokenDetail.oracle_text && (
                      <div className="token-detail-oracle">{tokenDetail.oracle_text}</div>
                    )}
                  </div>

                  {/* Verso (dupla face) */}
                  {tokenDetail.double_faced && tokenDetail.back_name && (
                    <div className="token-detail-face token-detail-back-face">
                      <div className="token-face-label">Verso</div>
                      <h3 className="token-detail-name">{tokenDetail.back_name}</h3>
                      <div className="token-detail-type">{tokenDetail.back_type_line}</div>
                      {tokenDetail.back_power && (
                        <div className="token-detail-pt">{tokenDetail.back_power} / {tokenDetail.back_toughness}</div>
                      )}
                      {tokenDetail.back_oracle_text && (
                        <div className="token-detail-oracle">{tokenDetail.back_oracle_text}</div>
                      )}
                    </div>
                  )}

                  <div className="token-detail-meta-row">
                    <span className="token-set">{tokenDetail.set_code} #{tokenDetail.collection_number}</span>
                    {tokenDetail.artist && <span>🎨 {tokenDetail.artist}</span>}
                    {tokenDetail.foil && <span className="token-foil-badge">✦ Foil</span>}
                    {tokenDetail.double_faced && <span className="token-dfc-badge">↔ Dupla Face</span>}
                    <span>×{tokenDetail.quantity}</span>
                  </div>

                  <div className="token-detail-actions">
                    <div className="token-qty-row">
                      <button type="button" className="token-qty-btn" onClick={() => { handleTokenQuantityChange(tokenDetail, -1); setTokenDetail(prev => prev ? { ...prev, quantity: Math.max(1, prev.quantity - 1) } : prev); }}>−</button>
                      <span className="token-qty">×{tokenDetail.quantity}</span>
                      <button type="button" className="token-qty-btn" onClick={() => { handleTokenQuantityChange(tokenDetail, +1); setTokenDetail(prev => prev ? { ...prev, quantity: prev.quantity + 1 } : prev); }}>+</button>
                    </div>
                    <button type="button" className="danger" onClick={() => { handleTokenDelete(tokenDetail.id); setTokenDetail(null); }}>
                      ✕ Remover token
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Modal adicionar token */}
          {tokenAddModal && (() => {
            const frontDone = tokenPreviewFront?.found;
            const backDone = tokenPreviewBack?.found;
            const canConfirm = tokenForm.double_faced ? (frontDone && backDone) : frontDone;
            const isSaving = tokenSearchingFront || tokenSearchingBack;
            return (
              <div className="modal-overlay" onClick={() => { if (!isSaving) setTokenAddModal(false); }}>
                <div role="dialog" aria-modal="true" className="modal token-add-modal" onClick={e => e.stopPropagation()}>
                  <button className="modal-close" aria-label="Fechar" onClick={() => setTokenAddModal(false)}>✕</button>
                  <h3>Adicionar Token</h3>
                  <p className="quick-add-hint">
                    Informe a sigla da coleção <strong>sem o "t"</strong> (ex: <code>grn</code>) e o número do token.
                  </p>

                  {/* Opções globais */}
                  <div className="token-options-row">
                    <label>
                      Quantidade
                      <input type="number" min="1" value={tokenForm.quantity}
                        onChange={e => setTokenForm({ ...tokenForm, quantity: Number(e.target.value) })} />
                    </label>
                    <label className="checkbox-label">
                      <input type="checkbox" checked={tokenForm.foil}
                        onChange={e => setTokenForm({ ...tokenForm, foil: e.target.checked })} />
                      ✦ Foil
                    </label>
                    <label className="checkbox-label token-dfc-toggle">
                      <input type="checkbox" checked={tokenForm.double_faced}
                        onChange={e => { setTokenForm({ ...tokenForm, double_faced: e.target.checked }); setTokenPreviewBack(null); }} />
                      ↔ Dupla Face
                    </label>
                  </div>

                  {/* Busca da FRENTE */}
                  <div className="token-face-section">
                    <div className="token-face-section-title">
                      {tokenForm.double_faced ? "Frente" : "Token"}
                      {frontDone && <span className="token-face-ok">✓</span>}
                    </div>
                    {frontDone ? (
                      <div className="token-face-preview">
                        {tokenPreviewFront.token?.image_url && (
                          <img src={tokenPreviewFront.token.image_url} alt={tokenPreviewFront.token.name} className="token-face-preview-img" />
                        )}
                        <div>
                          <strong>{tokenPreviewFront.token?.name}</strong>
                          <div className="token-face-preview-type">{tokenPreviewFront.token?.type_line}</div>
                          {tokenPreviewFront.token?.power && <div>{tokenPreviewFront.token.power}/{tokenPreviewFront.token.toughness}</div>}
                          <div className="token-face-preview-set">{tokenPreviewFront.token?.set_code} #{tokenPreviewFront.token?.collection_number}</div>
                        </div>
                        <button type="button" className="token-face-reset" onClick={() => setTokenPreviewFront(null)}>✎</button>
                      </div>
                    ) : (
                      <form className="token-face-form" onSubmit={handleTokenSearchFront}>
                        <input required placeholder="Sigla (ex: grn)" value={tokenForm.set_code}
                          onChange={e => setTokenForm({ ...tokenForm, set_code: e.target.value.toLowerCase().trim() })} />
                        <input required placeholder="Nº (ex: 1)" value={tokenForm.collection_number}
                          onChange={e => setTokenForm({ ...tokenForm, collection_number: e.target.value.trim() })} />
                        <button type="submit" disabled={tokenSearchingFront}>
                          {tokenSearchingFront ? "…" : "🔍"}
                        </button>
                      </form>
                    )}
                  </div>

                  {/* Busca do VERSO (dupla face) */}
                  {tokenForm.double_faced && (
                    <div className="token-face-section">
                      <div className="token-face-section-title">
                        Verso
                        {backDone && <span className="token-face-ok">✓</span>}
                      </div>
                      {backDone ? (
                        <div className="token-face-preview">
                          {tokenPreviewBack.token?.image_url && (
                            <img src={tokenPreviewBack.token.image_url} alt={tokenPreviewBack.token.name} className="token-face-preview-img" />
                          )}
                          <div>
                            <strong>{tokenPreviewBack.token?.name}</strong>
                            <div className="token-face-preview-type">{tokenPreviewBack.token?.type_line}</div>
                            {tokenPreviewBack.token?.power && <div>{tokenPreviewBack.token.power}/{tokenPreviewBack.token.toughness}</div>}
                            <div className="token-face-preview-set">{tokenPreviewBack.token?.set_code} #{tokenPreviewBack.token?.collection_number}</div>
                          </div>
                          <button type="button" className="token-face-reset" onClick={() => setTokenPreviewBack(null)}>✎</button>
                        </div>
                      ) : (
                        <form className="token-face-form" onSubmit={handleTokenSearchBack}>
                          <input required placeholder="Sigla (ex: grn)" value={tokenForm.back_set_code}
                            onChange={e => setTokenForm({ ...tokenForm, back_set_code: e.target.value.toLowerCase().trim() })} />
                          <input required placeholder="Nº (ex: 2)" value={tokenForm.back_collection_number}
                            onChange={e => setTokenForm({ ...tokenForm, back_collection_number: e.target.value.trim() })} />
                          <button type="submit" disabled={tokenSearchingBack}>
                            {tokenSearchingBack ? "…" : "🔍"}
                          </button>
                        </form>
                      )}
                    </div>
                  )}

                  {/* Preview dupla face */}
                  {tokenForm.double_faced && frontDone && backDone && (
                    <div className="token-dfc-preview-row">
                      <img src={tokenPreviewFront.token?.image_url} alt={tokenPreviewFront.token?.name} className="token-dfc-preview-img" />
                      <span className="token-dfc-arrow">↔</span>
                      <img src={tokenPreviewBack.token?.image_url} alt={tokenPreviewBack.token?.name} className="token-dfc-preview-img" />
                    </div>
                  )}

                  {tokenSearchError && <p className="form-error">{tokenSearchError}</p>}

                  {canConfirm && (
                    <div className="token-preview-actions">
                      <button type="button" className="confirm-yes" disabled={isSaving} onClick={handleTokenConfirm}>
                        {isSaving ? "Salvando…" : "✓ Adicionar à coleção"}
                      </button>
                      <button type="button" className="confirm-no" onClick={() => { setTokenPreviewFront(null); setTokenPreviewBack(null); setTokenSearchError(""); }}>
                        ← Buscar outro
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* ── ABA PONTUAÇÃO ── */}
      {activeTab === "score" && (
        <>

          {/* Vista: Lista de sessões */}
          {sessionView === "list" && (
            <section className="grid">
              <section className="card form score-form-panel">
                <h2>Pontuação</h2>
                <p className="score-form-intro">Gerencie sessões de jogo e controle de vida.</p>
                <div className="score-form-stats">
                  <div className="score-form-stat">
                    <span className="score-form-stat-num">{gameSessions.length}</span>
                    <span className="score-form-stat-label">Sessões</span>
                  </div>
                  <div className="score-form-stat">
                    <span className="score-form-stat-num">{gameSessions.filter(s => s.status === "active").length}</span>
                    <span className="score-form-stat-label">Ativas</span>
                  </div>
                  <div className="score-form-stat">
                    <span className="score-form-stat-num">{gameSessions.filter(s => s.status === "finished").length}</span>
                    <span className="score-form-stat-label">Encerradas</span>
                  </div>
                </div>
                {sessionError && <p className="form-error">{sessionError}</p>}
                <button type="button" onClick={() => { setSessionError(""); setCreateStep(1); setSessionView("create"); }}>
                  + Nova Sessão
                </button>
              </section>
              <section className="card list-section score-list-panel">
                <div className="list-header">
                  <div className="list-header-top">
                    <h2>Sessões de Jogo <span className="total-badge">{gameSessions.length}</span></h2>
                  </div>
                </div>
                {gameSessions.length === 0 ? (
                  <p className="score-empty-inline">Nenhuma sessão ainda.</p>
                ) : (
                <div className="score-session-cards">
                  {gameSessions.map(s => (
                    <div key={s.id} className={`score-session-card${s.status === "finished" ? " finished" : ""}`}>
                      <div className="score-session-card-header">
                        <span className={`score-badge ${s.status}`}>
                          {s.status === "active" ? "Ativo" : "Encerrado"}
                        </span>
                        <span className="score-format-tag">{s.format}</span>
                        <span className="score-life-tag">♥ {s.starting_life}</span>
                      </div>
                      <h3 className="score-session-name">{s.name}</h3>
                      <div className="score-players-summary">
                        {(s.players || []).map(p => (
                          <span key={p.id} className={`score-player-chip${p.is_eliminated ? " elim" : ""}`}>
                            {p.short_code}{p.is_eliminated ? " ☠" : ""}
                          </span>
                        ))}
                      </div>
                      <p className="score-session-date">
                        {new Date(s.created_at).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" })}
                        {s.ended_at && ` — Encerrada ${new Date(s.ended_at).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}`}
                        {s.duration_seconds > 0 && ` · ⏱ ${formatTimer(s.duration_seconds)}`}
                      </p>
                      <div className="score-session-actions">
                        <button type="button" className="score-btn-primary" onClick={() => handleOpenSession(s.id)}>
                          {s.status === "active" ? "▶ Jogar" : "👁 Ver"}
                        </button>
                        {s.status === "finished" && (
                          <button type="button" className="score-btn-secondary" onClick={() => handleRestoreSession(s.id)}>↩ Restaurar</button>
                        )}
                        <button type="button" className="score-btn-danger" onClick={() => handleDeleteSession(s.id)}>🗑</button>
                      </div>
                    </div>
                  ))}
                </div>
                )}
              </section>
            </section>
          )}

          {/* Vista: Criar sessão — wizard 2 passos */}
          {sessionView === "create" && (
            <div className="score-create-page">
              <button type="button" className="score-back-btn" onClick={() => setSessionView("list")}>← Voltar</button>

              {/* Indicador de passos */}
              <div className="score-wizard-steps">
                <div className={`score-wizard-step${createStep >= 1 ? " done" : ""}`}>
                  <span className="score-wizard-step-num">1</span>
                  <span className="score-wizard-step-label">Sessão</span>
                </div>
                <div className="score-wizard-step-line" />
                <div className={`score-wizard-step${createStep >= 2 ? " done" : ""}`}>
                  <span className="score-wizard-step-num">2</span>
                  <span className="score-wizard-step-label">Jogadores</span>
                </div>
              </div>

              <form className="card form score-wizard-form" onSubmit={createStep === 1 ? e => { e.preventDefault(); if (sessionForm.name.trim()) setCreateStep(2); } : handleCreateSession}>
                {createStep === 1 && (
                  <>
                    <h2 className="score-wizard-title">⚔ Nova Sessão</h2>
                    <label>
                      Nome da sessão
                      <input
                        autoFocus
                        required
                        placeholder="Commander sexta-feira"
                        value={sessionForm.name}
                        onChange={e => setSessionForm({ ...sessionForm, name: e.target.value })}
                      />
                    </label>
                    <div className="score-form-row">
                      <label>
                        Formato
                        <select
                          value={sessionForm.format}
                          onChange={e => {
                            const fmt = e.target.value;
                            const life = fmt === "Casual" || fmt === "Standard" || fmt === "Modern" || fmt === "Pioneer" || fmt === "Legacy" ? 20 : 40;
                            setSessionForm({ ...sessionForm, format: fmt, starting_life: life });
                          }}
                        >
                          <option>Commander</option>
                          <option>Casual</option>
                          <option>Standard</option>
                          <option>Modern</option>
                          <option>Pioneer</option>
                          <option>Legacy</option>
                        </select>
                      </label>
                      <label>
                        Vida inicial
                        <input
                          type="number"
                          min={1}
                          value={sessionForm.starting_life}
                          onChange={e => setSessionForm({ ...sessionForm, starting_life: Number(e.target.value) })}
                        />
                      </label>
                    </div>
                    {/* Preview dos formatos */}
                    <div className="score-format-chips">
                      {[["Commander","40♥","100 cartas, 4 jog."],["Casual","20♥","Livre"],["Standard","20♥","Rotação atual"]].map(([fmt, life, desc]) => (
                        <button
                          key={fmt}
                          type="button"
                          className={`score-format-chip${sessionForm.format === fmt ? " active" : ""}`}
                          onClick={() => setSessionForm({ ...sessionForm, format: fmt, starting_life: fmt === "Commander" ? 40 : 20 })}
                        >
                          <span className="score-format-chip-name">{fmt}</span>
                          <span className="score-format-chip-life">{life}</span>
                          <span className="score-format-chip-desc">{desc}</span>
                        </button>
                      ))}
                    </div>
                    <div className="score-form-actions">
                      <button type="submit" className="score-btn-primary" disabled={!sessionForm.name.trim()}>
                        Próximo →
                      </button>
                    </div>
                  </>
                )}

                {createStep === 2 && (
                  <>
                    <h2 className="score-wizard-title">👥 Jogadores</h2>
                    <p className="score-form-intro">{sessionForm.name} · {sessionForm.format} · ♥ {sessionForm.starting_life}</p>

                    <div className="score-players-header">
                      <h3>Jogadores <span className="score-player-count">({sessionPlayers.length}/8)</span></h3>
                      {sessionPlayers.length < 8 && (
                        <button
                          type="button"
                          className="score-btn-secondary"
                          onClick={() => setSessionPlayers([...sessionPlayers, { ...EMPTY_PLAYER_ROW }])}
                        >
                          + Jogador
                        </button>
                      )}
                    </div>

                    {sessionPlayers.map((p, i) => (
                      <div key={i} className="score-player-block">
                        <div className="score-player-row">
                          <span className="score-player-color-dot" style={{ background: PLAYER_COLORS[i % PLAYER_COLORS.length] }} />
                          <input
                            placeholder="Nome do jogador"
                            value={p.name}
                            required
                            onChange={e => {
                              const ps = [...sessionPlayers];
                              ps[i] = { ...ps[i], name: e.target.value };
                              setSessionPlayers(ps);
                            }}
                          />
                          <input
                            className="score-short-input"
                            placeholder="Sigla"
                            maxLength={3}
                            value={p.short_code}
                            required
                            onChange={e => {
                              const ps = [...sessionPlayers];
                              ps[i] = { ...ps[i], short_code: e.target.value.toUpperCase() };
                              setSessionPlayers(ps);
                            }}
                          />
                          {sessionPlayers.length > 2 && (
                            <button
                              type="button"
                              className="score-remove-row"
                              onClick={() => setSessionPlayers(sessionPlayers.filter((_, j) => j !== i))}
                            >✕</button>
                          )}
                        </div>
                        <CommanderSearch
                          selected={p._cmd}
                          onSelect={cmd => {
                            const ps = [...sessionPlayers];
                            ps[i] = { ...ps[i], commander_set_code: cmd.set_code, commander_collection_number: cmd.collection_number, _cmd: cmd };
                            setSessionPlayers(ps);
                          }}
                          onClear={() => {
                            const ps = [...sessionPlayers];
                            ps[i] = { ...ps[i], commander_set_code: "", commander_collection_number: "", _cmd: null };
                            setSessionPlayers(ps);
                          }}
                        />
                      </div>
                    ))}

                    {sessionError && <p className="score-error">{sessionError}</p>}
                    <div className="score-form-actions">
                      <button type="button" className="score-btn-secondary" onClick={() => setCreateStep(1)}>← Voltar</button>
                      <button type="submit" className="score-btn-primary" disabled={sessionLoading}>
                        {sessionLoading ? "Criando…" : "✓ Iniciar Sessão"}
                      </button>
                    </div>
                  </>
                )}
              </form>
            </div>
          )}

          {/* Modal de Layout */}
          {showLayoutModal && activeSession && (() => {
            const LAYOUT_OPTIONS = [
              { id: "mesa",  title: "Mesa",
                svg: <svg viewBox="0 0 22 16" fill="currentColor" width="18" height="13"><rect x="0" y="0" width="9" height="6" rx="1.5" opacity="0.4"/><rect x="13" y="0" width="9" height="6" rx="1.5" opacity="0.4"/><rect x="0" y="10" width="9" height="6" rx="1.5"/><rect x="13" y="10" width="9" height="6" rx="1.5"/></svg> },
              { id: "l-1x",  title: "1 em cima",
                svg: <svg viewBox="0 0 22 16" fill="currentColor" width="18" height="13"><rect x="0" y="0" width="22" height="6" rx="1.5" opacity="0.4"/><rect x="0" y="10" width="9" height="6" rx="1.5"/><rect x="13" y="10" width="9" height="6" rx="1.5"/></svg> },
              { id: "l-x1",  title: "1 embaixo",
                svg: <svg viewBox="0 0 22 16" fill="currentColor" width="18" height="13"><rect x="0" y="0" width="9" height="6" rx="1.5" opacity="0.4"/><rect x="13" y="0" width="9" height="6" rx="1.5" opacity="0.4"/><rect x="0" y="10" width="22" height="6" rx="1.5"/></svg> },
              { id: "l-1-1", title: "Meio a meio",
                svg: <svg viewBox="0 0 22 16" fill="currentColor" width="18" height="13"><rect x="0" y="0" width="22" height="6" rx="1.5" opacity="0.4"/><rect x="0" y="10" width="22" height="6" rx="1.5"/></svg> },
            ];
            const { layout, slots } = layoutModalDraft;
            const n = activeSession.players.length;
            const slotGroups = getSlotGroups(layout, n);
            const maxModalCols = slotGroups.reduce((m, g) => Math.max(m, g.indices.length), 1);

            // Click-to-swap: clica num slot, depois em outro → troca de posição
            function handleSlotClick(slotIdx) {
              if (layoutSelectedSlot === null) {
                setLayoutSelectedSlot(slotIdx);
              } else if (layoutSelectedSlot === slotIdx) {
                setLayoutSelectedSlot(null);
              } else {
                const newSlots = [...slots];
                [newSlots[layoutSelectedSlot], newSlots[slotIdx]] = [newSlots[slotIdx], newSlots[layoutSelectedSlot]];
                setLayoutModalDraft(d => ({ ...d, slots: newSlots }));
                setLayoutSelectedSlot(null);
              }
            }

            return (
              <div className="layout-modal-overlay" onClick={() => { setShowLayoutModal(false); setLayoutSelectedSlot(null); }}>
                <div className="layout-modal" onClick={e => e.stopPropagation()}>
                  <h3 className="layout-modal-title">Configurar Layout</h3>

                  {/* Seletor de tipo */}
                  <div className="layout-modal-type-row">
                    {LAYOUT_OPTIONS.map(opt => (
                      <button key={opt.id} type="button"
                        className={`layout-modal-type-btn${layout === opt.id ? " active" : ""}`}
                        onClick={() => {
                          setLayoutModalDraft({ layout: opt.id, slots: activeSession.players.map(p => p.id) });
                          setLayoutSelectedSlot(null);
                        }}
                      >
                        {opt.svg}
                        <span>{opt.title}</span>
                      </button>
                    ))}
                  </div>

                  {/* Instrução */}
                  <p className="layout-modal-hint">
                    {layoutSelectedSlot !== null
                      ? "Clique em outro jogador para trocar de posição"
                      : "Clique em um jogador para selecionar e trocar de posição"}
                  </p>

                  {/* Grid de slots com card visual */}
                  <div className="layout-modal-preview">
                    {slotGroups.map((group, gi) => (
                      <div key={gi} className={`layout-modal-row${group.flipped ? " flipped" : ""}`}
                        style={{ '--mcols': maxModalCols }}>
                        {group.flipped && group.indices.length > 0 && (
                          <div className="layout-modal-row-label">↻ Sentado do lado oposto</div>
                        )}
                        <div className="layout-modal-row-cards">
                          {group.indices.map(slotIdx => {
                            const pid = slots[slotIdx];
                            const player = pid ? activeSession.players.find(p => p.id === pid) : null;
                            const isSelected = layoutSelectedSlot === slotIdx;
                            return (
                              <button key={slotIdx} type="button"
                                className={`layout-modal-card${isSelected ? " selected" : ""}${group.flipped ? " flipped" : ""}`}
                                onClick={() => handleSlotClick(slotIdx)}
                                style={{ '--mcols': maxModalCols }}
                              >
                                {player?.commander_image_url && (
                                  <div className="layout-modal-card-bg">
                                    <img src={player.commander_image_url} alt="" />
                                    <div className="layout-modal-card-fade" />
                                  </div>
                                )}
                                <div className="layout-modal-card-body">
                                  <span className="layout-modal-card-code">{player?.short_code ?? "?"}</span>
                                  <span className="layout-modal-card-name">{player?.name ?? `Posição ${slotIdx + 1}`}</span>
                                  {player?.commander_name && (
                                    <span className="layout-modal-card-cmd">{player.commander_name}</span>
                                  )}
                                </div>
                                {isSelected && <div className="layout-modal-card-glow" />}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="layout-modal-footer">
                    <button type="button" className="layout-modal-cancel"
                      onClick={() => { setShowLayoutModal(false); setLayoutSelectedSlot(null); }}>
                      Cancelar
                    </button>
                    <button type="button" className="layout-modal-confirm" onClick={confirmLayout}>
                      Confirmar
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Vista: Jogar */}
          {sessionView === "play" && activeSession && (
            <div className={`score-play-page${isFullscreen && !document.fullscreenElement && !document.webkitFullscreenElement ? " css-fullscreen" : ""}`} ref={playPageRef} data-layout={playLayout}>
              <div className="score-play-header">
                {!isFullscreen && (
                  <button type="button" className="score-back-btn" onClick={() => { setSessionView("list"); setActiveSession(null); }}>
                    ← Sessões
                  </button>
                )}
                <div className="score-play-meta">
                  <span className="score-play-name">{activeSession.name}</span>
                  <span className="score-format-tag">{activeSession.format}</span>
                  <span className={`score-badge ${activeSession.status}`}>
                    {activeSession.status === "active" ? "● Ativo" : "■ Encerrado"}
                  </span>
                  {activeSession.status === "active" && (
                    <span className="score-timer" title="Duração da sessão">⏱ {formatTimer(sessionTimerSecs)}</span>
                  )}
                </div>
                <div className="score-play-actions">
                  <button type="button" className="score-layout-open-btn" onClick={() => openLayoutModal(activeSession)}>
                    <svg viewBox="0 0 16 16" fill="currentColor" width="13" height="13"><rect x="0" y="0" width="7" height="6" rx="1" opacity="0.5"/><rect x="9" y="0" width="7" height="6" rx="1" opacity="0.5"/><rect x="0" y="10" width="7" height="6" rx="1"/><rect x="9" y="10" width="7" height="6" rx="1"/></svg>
                    Layout
                  </button>
                  {activeSession.status === "active" && (
                    <>
                      <button type="button" className="score-btn-secondary score-highroll-btn"
                        onClick={handleHighRoll}
                        disabled={highRollState?.rolling}
                        title="High Roll — decide aleatoriamente quem começa">
                        🎲
                      </button>
                      <button type="button" className="score-btn-secondary" onClick={handleResetSession}>↺</button>
                      <button type="button" className="score-btn-danger" onClick={handleFinishSession}>■ Encerrar</button>
                    </>
                  )}
                  {activeSession.status === "finished" && (
                    <>
                      <button type="button" className="score-btn-secondary" onClick={() => setShowGameSummary(s => !s)}>📊 Resumo</button>
                      <button type="button" className="score-btn-secondary" onClick={() => handleRestoreSession(activeSession.id)}>↩ Restaurar</button>
                    </>
                  )}
                  <button type="button" className="score-fullscreen-btn" title={isFullscreen ? "Sair da tela cheia" : "Tela cheia"} onClick={toggleFullscreen}>
                    {isFullscreen ? "⛶" : "⛶"}
                  </button>
                </div>
              </div>

              {sessionError && <p className="score-error score-error-inline">{sessionError}</p>}

              {/* ── Timer de turno ── */}
              {activeSession.status === "active" && (
                <div className="turn-timer-bar">
                  {!turnTimerActive ? (
                    <button type="button" className="turn-timer-btn start" onClick={startTurnTimer}>
                      ⏱ Iniciar cronômetro de turno
                    </button>
                  ) : (() => {
                    const aliveTurn  = activeSession.players.filter(p => !p.is_eliminated);
                    const curPlayer  = aliveTurn[turnPlayerIdx % Math.max(aliveTurn.length, 1)];
                    const curColor   = curPlayer
                      ? PLAYER_COLORS[activeSession.players.indexOf(curPlayer) % PLAYER_COLORS.length]
                      : null;
                    const roundNum   = aliveTurn.length > 0
                      ? Math.ceil(turnNumber / aliveTurn.length)
                      : 1;
                    return (
                      <>
                        <div className="turn-timer-info">
                          {curPlayer && (
                            <span className="turn-timer-player" style={{ '--tc': curColor }}>
                              <span className="turn-timer-player-dot" style={{ background: curColor }} />
                              {curPlayer.name}
                            </span>
                          )}
                          <span className="turn-timer-badges">
                            <span className="turn-timer-badge">T{turnNumber}</span>
                            {aliveTurn.length > 1 && <span className="turn-timer-badge muted">R{roundNum}</span>}
                          </span>
                          <span className="turn-timer-elapsed">{formatTimer(turnElapsed)}</span>
                          <span className="turn-timer-sep">·</span>
                          <span className="turn-timer-session">{formatTimer(sessionTimerSecs)}</span>
                        </div>
                        <div className="turn-timer-actions">
                          <button type="button" className="turn-timer-btn next" onClick={nextTurn}>⏭ Próximo</button>
                          <button type="button" className="turn-timer-btn stop" onClick={stopTurnTimer} title="Parar">✕</button>
                        </div>
                      </>
                    );
                  })()}
                </div>
              )}

              {/* Resumo pós-jogo */}
              {showGameSummary && (() => {
                const sorted = [...activeSession.players].sort((a, b) => {
                  if (!a.is_eliminated && !b.is_eliminated) return b.life - a.life;
                  if (!a.is_eliminated) return -1;
                  if (!b.is_eliminated) return 1;
                  return b.life - a.life;
                });
                const start = activeSession.created_at ? new Date(activeSession.created_at).getTime() : null;
                const end = activeSession.ended_at ? new Date(activeSession.ended_at).getTime() : Date.now();
                const duration = start ? formatTimer(Math.floor((end - start) / 1000)) : null;
                return (
                  <div className="score-summary-panel">
                    <div className="score-summary-header">
                      <span className="score-summary-title">🏆 Resumo da Partida</span>
                      {duration && <span className="score-summary-duration">⏱ {duration}</span>}
                      <button type="button" className="score-summary-close" onClick={() => setShowGameSummary(false)}>✕</button>
                    </div>
                    <div className="score-summary-rows">
                      {sorted.map((p, i) => {
                        const color = PLAYER_COLORS[activeSession.players.findIndex(x => x.id === p.id) % PLAYER_COLORS.length];
                        return (
                          <div key={p.id} className={`score-summary-row${i === 0 && !p.is_eliminated ? " winner" : p.is_eliminated ? " elim" : ""}`}>
                            <span className="score-summary-pos">{i === 0 && !p.is_eliminated ? "👑" : p.is_eliminated ? "💀" : `#${i+1}`}</span>
                            <span className="score-summary-avatar" style={{ background: color }}>{p.short_code}</span>
                            <span className="score-summary-name">{p.name}</span>
                            <span className="score-summary-life" style={{ color: p.is_eliminated ? "var(--danger)" : color }}>♥ {p.life}</span>
                            {p.commander_damage_received > 0 && <span className="score-summary-chip">⚔{p.commander_damage_received}</span>}
                            {p.poison > 0 && <span className="score-summary-chip">☠{p.poison}</span>}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {(() => {

                const alivePlayers = activeSession.players.filter(p => !p.is_eliminated);
                const winnerId = activeSession.status === "active" && activeSession.players.length > 1 && alivePlayers.length === 1
                  ? alivePlayers[0].id : null;
                const isFinished = activeSession.status === "finished";
                const hrRolling  = highRollState?.rolling ?? false;
                const hrRolls    = highRollState?.rolls   ?? {};
                const hrWinner   = highRollState?.winnerId ?? null;
                const activeTurnPlayerId = turnTimerActive && alivePlayers.length > 0
                  ? alivePlayers[turnPlayerIdx % alivePlayers.length]?.id
                  : null;
                const rawPlayers = activeSession.players;
                // Reordena jogadores conforme a ordem escolhida no modal de layout
                const players = playerDisplayOrder.length === rawPlayers.length
                  ? playerDisplayOrder.map(id => rawPlayers.find(p => p.id === id)).filter(Boolean)
                  : rawPlayers;
                const n = players.length;

                // Distribui jogadores em grupos de linhas — linha de cima sempre virada
                function getGroups() {
                  if (n <= 1) return [{ ps: players, flipped: false }];
                  switch (playLayout) {
                    case "mesa": {
                      const h = Math.ceil(n / 2);
                      return [
                        { ps: players.slice(0, h), flipped: true },
                        { ps: players.slice(h),    flipped: false },
                      ];
                    }
                    case "l-1x":
                      return [
                        { ps: players.slice(0, 1), flipped: true },
                        { ps: players.slice(1),    flipped: false },
                      ];
                    case "l-x1":
                      return [
                        { ps: players.slice(0, n - 1), flipped: true },
                        { ps: players.slice(n - 1),    flipped: false },
                      ];
                    case "l-1-1": {
                      const h2 = Math.ceil(n / 2);
                      return [
                        { ps: players.slice(0, h2), flipped: true },
                        { ps: players.slice(h2),    flipped: false },
                      ];
                    }
                    default:
                      return [{ ps: players, flipped: false }];
                  }
                }


                function renderCard(player, globalIdx, flipped) {
                  const color = PLAYER_COLORS[globalIdx % PLAYER_COLORS.length];
                  const isWinner = player.id === winnerId;
                  const isElim = player.is_eliminated;
                  const hist = lifeHistory[player.id];
                  const lifeClass = player.life <= 0 ? " dead" : player.life <= 5 ? " low" : player.life <= 10 ? " warn" : "";
                  const hrVal        = hrRolls[player.id];
                  const isHrWinner   = hrWinner === player.id;
                  const isHrLoser    = hrWinner !== null && hrWinner !== player.id;
                  const hrActive     = highRollState !== null;

                  const isActiveTurn = activeTurnPlayerId === player.id;
                  const lifeDelta = lifeDeltas[player.id];
                  const cmdMap = localCmdByOpponent[player.id] ?? {};
                  const maxSingleCmd = Object.keys(cmdMap).length > 0
                    ? Math.max(...Object.values(cmdMap))
                    : player.commander_damage_received;
                  const anyCounterDanger = player.poison >= 7 || maxSingleCmd >= 15;
                  const anyCounterDead   = player.poison >= 10 || maxSingleCmd >= 21;

                  return (
                    <div
                      key={player.id}
                      className={`score-prow${isElim ? " prow-elim" : ""}${isWinner ? " prow-winner" : ""}${flipped ? " prow-flipped" : ""}${player.commander_image_url ? " has-bg" : ""}${isHrWinner ? " prow-hr-winner" : ""}${isHrLoser ? " prow-hr-loser" : ""}${isActiveTurn ? " prow-active-turn" : ""}`}
                      style={{ '--pcolor': color }}
                    >
                      {/* Glow de cor do jogador */}
                      <div className="prow-color-glow" />

                      {/* Indicador de turno ativo */}
                      {isActiveTurn && <div className="prow-turn-indicator" />}

                      {/* Arte do comandante */}
                      {player.commander_image_url && (
                        <div className="score-prow-bg">
                          <img src={player.commander_image_url} alt="" />
                          <div className="score-prow-bg-fade" />
                        </div>
                      )}

                      {/* Overlay de High Roll */}
                      {hrActive && (
                        <div className={`prow-hr-overlay${isHrWinner ? " hr-flash" : ""}`}>
                          <div className={`prow-hr-die${hrRolling ? " rolling" : ""}${isHrWinner ? " winner" : ""}`}>
                            {hrVal ?? "?"}
                          </div>
                          {isHrWinner && !hrRolling && (
                            <div className="prow-hr-label">🏆 Começa!</div>
                          )}
                        </div>
                      )}

                      {/* Overlay de eliminação */}
                      {isElim && (
                        <div className="score-prow-elim-overlay">
                          <span className="score-prow-elim-skull">💀</span>
                          <span className="score-prow-elim-reason">
                            {player.eliminated_reason === "life" ? "Sem vida" : player.eliminated_reason === "commander_damage" ? "Dano de comandante" : "Eliminado"}
                          </span>
                          {!isFinished && (
                            <button type="button" className="score-revive-btn" onClick={e => { e.stopPropagation(); handleRevivePlayer(player.id); }}>
                              ↩ Reviver
                            </button>
                          )}
                        </div>
                      )}

                      {/* Vencedor */}
                      {isWinner && <div className="score-prow-winner-crown">👑 Vencedor!</div>}

                      {/* Zonas de toque — interação principal (toque esq = −1 | dir = +1) */}
                      {!isElim && !isFinished && (
                        <>
                          <button type="button" className="prow-tap-zone prow-tap-neg"
                            onClick={() => { showLifeDelta(player.id, -1); handleUpdatePlayer(player.id, "life", -1); }}
                            aria-label="−1 vida" />
                          <button type="button" className="prow-tap-zone prow-tap-pos"
                            onClick={() => { showLifeDelta(player.id, +1); handleUpdatePlayer(player.id, "life", +1); }}
                            aria-label="+1 vida" />
                        </>
                      )}

                      {/* Número de vida — herói */}
                      <div className="prow-life-area">
                        {lifeDelta && (
                          <span key={lifeDelta.key} className={`prow-life-delta${lifeDelta.value > 0 ? " pos" : " neg"}`}>
                            {lifeDelta.value > 0 ? "+" : ""}{lifeDelta.value}
                          </span>
                        )}
                        <span className={`score-life-giant${lifeClass}`}>{player.life}</span>
                        {hist && <LifeSparkline history={hist} color={color} />}
                      </div>

                      {/* Barra de informações — base do card */}
                      <div className="prow-info-bar">
                        <div className="prow-avatar-sm" style={{ background: color }}>{player.short_code}</div>
                        <div className="prow-namestack">
                          <span className="prow-player-name">{player.name}</span>
                          {player.commander_name && <span className="prow-cmd-sm">⚔ {player.commander_name}</span>}
                        </div>
                        {!isElim && (
                          <div className="prow-quick-btns">
                            <button type="button" className="prow-quick-btn prow-qneg" disabled={isFinished}
                              onClick={() => { showLifeDelta(player.id, -5); handleUpdatePlayer(player.id, "life", -5); }}>−5</button>
                            <button type="button" className="prow-quick-btn prow-qpos" disabled={isFinished}
                              onClick={() => { showLifeDelta(player.id, +5); handleUpdatePlayer(player.id, "life", +5); }}>+5</button>
                          </div>
                        )}
                        <button
                          type="button"
                          className={`prow-counters-btn${anyCounterDanger ? " warn" : ""}${anyCounterDead ? " dead" : ""}`}
                          onClick={() => setCounterModalPlayerId(player.id)}
                        >
                          <span>⚔ {maxSingleCmd}</span>
                          <span className={player.poison >= 10 ? "counter-dead" : player.poison >= 7 ? "counter-warn" : ""}>☠ {player.poison}</span>
                          {(player.experience ?? 0) > 0 && <span>✨ {player.experience}</span>}
                          {(player.energy ?? 0) > 0 && <span>⚡ {player.energy}</span>}
                        </button>
                        <button type="button" className="prow-edit-btn" onClick={() => setEditPlayerModal(player)} title="Editar jogador">✎</button>
                        {!isFinished && n > 2 && !isElim && (
                          <button type="button" className="prow-remove-btn" onClick={() => handleRemoveSessionPlayer(player.id)} title="Remover">✕</button>
                        )}
                      </div>
                    </div>
                  );
                }

                const groups = getGroups();
                const maxCols = groups.reduce((m, g) => Math.max(m, g.ps.length), 1);

                let cursor = 0;
                return (
                  <div className="score-players-arena">
                    {groups.map((group, gi) => {
                      const start = cursor;
                      cursor += group.ps.length;
                      return (
                        <div
                          key={gi}
                          className={`layout-row${group.flipped ? " row-flipped" : ""}`}
                          style={{ '--cols': maxCols }}
                        >
                          {group.ps.map((p, i) => renderCard(p, start + i, group.flipped))}
                        </div>
                      );
                    })}
                  </div>
                );
              })()}

              {/* Modal de contadores — abre fora do layout de cards para não esticar vizinhos */}
              {counterModalPlayerId !== null && (() => {
                const cPlayer = activeSession.players.find(p => p.id === counterModalPlayerId);
                if (!cPlayer) return null;
                const rawPlayers2 = activeSession.players;
                const allPlayers2 = playerDisplayOrder.length === rawPlayers2.length
                  ? playerDisplayOrder.map(id => rawPlayers2.find(p => p.id === id)).filter(Boolean)
                  : rawPlayers2;
                const opponents2 = allPlayers2.filter(p => p.id !== counterModalPlayerId);
                const cmdMap = localCmdByOpponent[counterModalPlayerId] ?? {};
                const cColor = PLAYER_COLORS[allPlayers2.findIndex(p => p.id === counterModalPlayerId) % PLAYER_COLORS.length];
                const cIsFinished = activeSession.status === "finished";
                return (
                  <div className="score-counters-modal-overlay" onClick={() => setCounterModalPlayerId(null)}>
                    <div className="score-counters-modal" onClick={e => e.stopPropagation()}>
                      {/* Cabeçalho */}
                      <div className="score-counters-modal-head">
                        <div className="score-counters-modal-title">
                          <span className="score-counters-modal-badge" style={{ background: cColor }}>{cPlayer.short_code}</span>
                          <span>{cPlayer.name}</span>
                        </div>
                        <button type="button" className="score-counters-modal-close" onClick={() => setCounterModalPlayerId(null)}>✕</button>
                      </div>

                      {/* Dano por comandante */}
                      <div className="score-counters-section-title">⚔ Dano por Comandante <span className="score-counters-total">(21 de qualquer fonte = eliminado)</span></div>
                      {opponents2.map((opp, oi) => {
                        const dmg = cmdMap[opp.id] ?? 0;
                        return (
                          <div key={opp.id} className="score-counter-row">
                            <span className="score-counter-label">
                              <span className="score-counter-badge" style={{ background: PLAYER_COLORS[allPlayers2.findIndex(p => p.id === opp.id) % PLAYER_COLORS.length] }}>{opp.short_code}</span>
                              {opp.commander_name || opp.name}
                            </span>
                            <div className="score-counter-controls">
                              <button type="button" disabled={cIsFinished} onClick={() => adjustCmdByOpponent(cPlayer.id, opp.id, -1)}>−</button>
                              <span className={`score-counter-val${dmg >= 21 ? " dead" : dmg >= 15 ? " low" : ""}`}>{dmg}</span>
                              <button type="button" disabled={cIsFinished} onClick={() => adjustCmdByOpponent(cPlayer.id, opp.id, +1)}>+</button>
                            </div>
                          </div>
                        );
                      })}

                      <div className="score-counters-divider" />

                      {/* Veneno */}
                      <div className="score-counter-row">
                        <span className="score-counter-label">☠ Veneno <small className="score-counter-tip">(10 = morte)</small></span>
                        <div className="score-counter-controls">
                          <button type="button" disabled={cIsFinished} onClick={() => handleUpdatePlayer(cPlayer.id, "poison", -1)}>−</button>
                          <span className={`score-counter-val${cPlayer.poison >= 10 ? " dead" : cPlayer.poison >= 7 ? " low" : ""}`}>{cPlayer.poison}</span>
                          <button type="button" disabled={cIsFinished} onClick={() => handleUpdatePlayer(cPlayer.id, "poison", +1)}>+</button>
                        </div>
                      </div>

                      {/* Experiência */}
                      <div className="score-counter-row">
                        <span className="score-counter-label">✨ Experiência</span>
                        <div className="score-counter-controls">
                          <button type="button" disabled={cIsFinished} onClick={() => handleUpdatePlayer(cPlayer.id, "experience", -1)}>−</button>
                          <span className="score-counter-val">{cPlayer.experience ?? 0}</span>
                          <button type="button" disabled={cIsFinished} onClick={() => handleUpdatePlayer(cPlayer.id, "experience", +1)}>+</button>
                        </div>
                      </div>

                      {/* Energia */}
                      <div className="score-counter-row">
                        <span className="score-counter-label">⚡ Energia</span>
                        <div className="score-counter-controls">
                          <button type="button" disabled={cIsFinished} onClick={() => handleUpdatePlayer(cPlayer.id, "energy", -1)}>−</button>
                          <span className="score-counter-val">{cPlayer.energy ?? 0}</span>
                          <button type="button" disabled={cIsFinished} onClick={() => handleUpdatePlayer(cPlayer.id, "energy", +1)}>+</button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Adicionar jogador */}
              {activeSession.status === "active" && (
                <div className="score-add-player-area">
                  {showAddPlayer ? (
                    <form className="score-add-player-form" onSubmit={handleAddSessionPlayer}>
                      <div className="score-player-row">
                        <input
                          placeholder="Nome"
                          value={addPlayerForm.name}
                          required
                          onChange={e => setAddPlayerForm({ ...addPlayerForm, name: e.target.value })}
                        />
                        <input
                          className="score-short-input"
                          placeholder="Sigla"
                          maxLength={3}
                          value={addPlayerForm.short_code}
                          required
                          onChange={e => setAddPlayerForm({ ...addPlayerForm, short_code: e.target.value.toUpperCase() })}
                        />
                      </div>
                      <CommanderSearch
                        selected={addPlayerForm._cmd}
                        onSelect={cmd => setAddPlayerForm({ ...addPlayerForm, commander_set_code: cmd.set_code, commander_collection_number: cmd.collection_number, _cmd: cmd })}
                        onClear={() => setAddPlayerForm({ ...addPlayerForm, commander_set_code: "", commander_collection_number: "", _cmd: null })}
                      />
                      <div className="score-player-row">
                        <button type="submit" className="score-btn-primary">Adicionar</button>
                        <button type="button" className="score-btn-secondary" onClick={() => setShowAddPlayer(false)}>Cancelar</button>
                      </div>
                    </form>
                  ) : (
                    activeSession.players.length < 8 && (
                      <button type="button" className="score-btn-secondary" onClick={() => setShowAddPlayer(true)}>
                        + Adicionar Jogador
                      </button>
                    )
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* ── MODAL EDITAR JOGADOR ── */}
      {editPlayerModal && (
        <EditPlayerModal
          player={editPlayerModal}
          onSave={(data) => handleSavePlayerMeta(editPlayerModal.id, data)}
          onClose={() => setEditPlayerModal(null)}
        />
      )}

      {/* ── MODAL CADASTRAR CARTA ── */}
      {quickAddModal && (
        <div className="modal-overlay" onClick={() => setQuickAddModal(false)}>
          <div role="dialog" aria-modal="true" className="modal quick-add-modal" onClick={(e) => e.stopPropagation()}>
            <button className="modal-close" aria-label="Fechar" onClick={() => setQuickAddModal(false)}>✕</button>
            <h2>✦ Cadastrar Carta</h2>

            {/* Abas */}
            <div className="qa-tabs">
              <button className={`qa-tab${quickAddTab === "individual" ? " active" : ""}`} onClick={() => setQuickAddTab("individual")}>Individual</button>
              <button className={`qa-tab${quickAddTab === "lote" ? " active" : ""}`} onClick={() => setQuickAddTab("lote")}>Em Lote</button>
            </div>

            {/* ── Individual ── */}
            {quickAddTab === "individual" && (
              <>
                <p className="quick-add-hint">Informe a sigla e o número da coleção para buscar a carta no Scryfall automaticamente.</p>
                <form className="quick-add-form" onSubmit={handleQuickAdd}>
                  <div className="qa-row-2col">
                    <label>
                      Sigla *
                      <input required autoFocus placeholder="KLD, BRO…"
                        value={quickAddForm.set_code}
                        style={{ textTransform: "uppercase" }}
                        onChange={(e) => setQuickAddForm({ ...quickAddForm, set_code: e.target.value.toUpperCase().trim() })} />
                    </label>
                    <label>
                      Número *
                      <input required placeholder="017, 253a"
                        value={quickAddForm.collection_number}
                        onChange={(e) => setQuickAddForm({ ...quickAddForm, collection_number: e.target.value.trim() })} />
                    </label>
                  </div>
                  <label>
                    Idioma
                    <select value={quickAddForm.language} onChange={(e) => setQuickAddForm({ ...quickAddForm, language: e.target.value })}>
                      <option value="EN">Inglês</option>
                      <option value="PT">Português</option>
                      <option value="ES">Espanhol</option>
                      <option value="JP">Japonês</option>
                      <option value="FR">Francês</option>
                      <option value="DE">Alemão</option>
                    </select>
                  </label>
                  <label>
                    Quantidade
                    <input type="number" min="1" value={quickAddForm.quantity}
                      onChange={(e) => setQuickAddForm({ ...quickAddForm, quantity: e.target.value })} />
                  </label>
                  <label>
                    Deck
                    <select value={quickAddForm.deck_id || 0} onChange={(e) => setQuickAddForm({ ...quickAddForm, deck_id: Number(e.target.value) })}>
                      <option value={0}>— Nenhum —</option>
                      {decks.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                  </label>
                  <label className="checkbox-label">
                    <input type="checkbox" checked={quickAddForm.foil}
                      onChange={(e) => setQuickAddForm({ ...quickAddForm, foil: e.target.checked })} />
                    ✦ Foil
                  </label>
                  <label className="checkbox-label proxy-checkbox">
                    <input type="checkbox" checked={quickAddForm.proxy || false}
                      onChange={(e) => setQuickAddForm({ ...quickAddForm, proxy: e.target.checked })} />
                    ⚠ Proxy
                  </label>
                  <button type="submit" className="quick-add-submit">Buscar e Confirmar →</button>
                </form>
              </>
            )}

            {/* ── Em Lote ── */}
            {quickAddTab === "lote" && (
              <div className="batch-add-wrap">
                <p className="quick-add-hint">Configure idioma e deck, adicione as cartas pela sigla + número e clique em Buscar todas.</p>

                {/* Configurações globais */}
                <div className="batch-global-row">
                  <label>
                    Idioma
                    <select value={batchGlobal.language} onChange={e => {
                      const newLang = e.target.value;
                      setBatchGlobal(g => ({ ...g, language: newLang }));
                      // Re-valida entradas que não têm idioma próprio
                      batchEntries.filter(en => !en.language).forEach((en, i) =>
                        setTimeout(() => validateBatchEntry({ ...en, language: undefined }), i * 100)
                      );
                    }}>
                      <option value="EN">Inglês</option>
                      <option value="PT">Português</option>
                      <option value="ES">Espanhol</option>
                      <option value="JP">Japonês</option>
                      <option value="FR">Francês</option>
                      <option value="DE">Alemão</option>
                    </select>
                  </label>
                  <label>
                    Deck
                    <select value={batchGlobal.deck_id} onChange={e => setBatchGlobal({ ...batchGlobal, deck_id: Number(e.target.value) })}>
                      <option value={0}>— Nenhum —</option>
                      {decks.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                  </label>
                  <label className="checkbox-label batch-foil-check">
                    <input type="checkbox" checked={batchGlobal.foil} onChange={e => setBatchGlobal({ ...batchGlobal, foil: e.target.checked })} />
                    ✦ Foil
                  </label>
                </div>

                {/* Lista de entradas */}
                {batchEntries.length > 0 && (
                  <ul className="batch-entry-list">
                    {batchEntries.map((en, i) => (
                      <BatchEntryRow
                        key={en.id}
                        en={en}
                        i={i}
                        globalFoil={batchGlobal.foil}
                        globalLang={batchGlobal.language}
                        validation={batchValidation[en.id]}
                        onQtyChange={handleBatchQtyChange}
                        onFoilToggle={handleBatchFoilToggle}
                        onLangChange={handleBatchLangChange}
                        onRemove={batchRemoveEntry}
                      />
                    ))}
                  </ul>
                )}

                {/* Input row */}
                <form className="batch-input-row" onSubmit={batchAddEntry}>
                  <input
                    className="batch-input-set"
                    placeholder="Sigla"
                    value={batchInputSet}
                    style={{ textTransform: "uppercase" }}
                    onChange={e => setBatchInputSet(e.target.value.toUpperCase())}
                    onPaste={e => {
                      const text = e.clipboardData.getData("text");
                      if (text.includes("\n") || text.includes(",")) {
                        e.preventDefault();
                        batchPasteLines(text);
                      }
                    }}
                  />
                  <input
                    className="batch-input-num"
                    placeholder="Número"
                    value={batchInputNum}
                    onChange={e => setBatchInputNum(e.target.value)}
                  />
                  <button type="submit" className="batch-input-add">+</button>
                </form>
                <p className="batch-paste-hint">Dica: cole várias linhas no formato <code>KLD 123</code> (uma por linha)</p>

                {(() => {
                  const anyLoading = batchEntries.some(e => batchValidation[e.id]?.status === "loading" || !batchValidation[e.id]);
                  return (
                    <button
                      type="button"
                      className="quick-add-submit batch-search-btn"
                      disabled={batchEntries.length === 0 || anyLoading}
                      onClick={handleBatchSearch}
                    >
                      {anyLoading && batchEntries.length > 0 ? "Validando…" : `Ver cartas (${batchEntries.length}) →`}
                    </button>
                  );
                })()}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── MODAL CONFIRMAR CADASTRO ── */}
      {(confirmCard || confirmLoading) && (
        <div className="modal-overlay" onClick={() => !confirmLoading && setConfirmCard(null)}>
          <div role="dialog" aria-modal="true" className="modal confirm-card-modal" onClick={(e) => e.stopPropagation()}>
            {confirmLoading ? (
              <div className="eval-loading">
                <div className="eval-spinner">⚙</div>
                <p className="eval-loading-text">Buscando na Scryfall…</p>
              </div>
            ) : (
              <>
                <button className="modal-close" aria-label="Fechar" onClick={() => setConfirmCard(null)}>✕</button>
                {confirmCard?.found && confirmCard.card ? (
                  <>
                    <div className="confirm-card-top">
                      <img
                        src={confirmCard.card.image_url}
                        alt={confirmCard.card.name}
                        className="confirm-card-img"
                      />
                      <div className="confirm-card-info">
                        <h2 className="confirm-card-title">{confirmCard.card.printed_name || confirmCard.card.name}</h2>
                        {confirmCard.card.printed_name && <p className="confirm-card-en">{confirmCard.card.name}</p>}
                        <div className="confirm-card-grid">
                          <div><span>Tipo</span><strong>{confirmCard.card.type || "—"}</strong></div>
                          <div><span>Custo</span><strong>{confirmCard.card.mana_cost || "—"}</strong></div>
                          <div><span>Set</span><strong>{confirmCard.card.set || "—"} #{confirmCard.card.number || "—"}</strong></div>
                          <div><span>Raridade</span><strong className={`rarity r-${(confirmCard.card.rarity || "x")[0].toLowerCase()}`}>{confirmCard.card.rarity || "—"}</strong></div>
                          <div><span>Artista</span><strong>{confirmCard.card.artist || "—"}</strong></div>
                          {confirmCard.card.prices?.usd && <div><span>Preço USD</span><strong className="price-tag">${confirmCard.card.prices.usd}</strong></div>}
                        </div>
                        {(confirmCard.card.printed_text || confirmCard.card.text) && (
                          <p className="confirm-card-text">{confirmCard.card.printed_text || confirmCard.card.text}</p>
                        )}
                      </div>
                    </div>
                    <p className="confirm-card-question">Esta é a carta que você quer cadastrar?</p>
                    <div className="confirm-card-actions">
                      <button type="button" className="confirm-yes" onClick={handleConfirmCreate}>✓ Sim, cadastrar esta carta</button>
                      <button type="button" className="confirm-no" onClick={() => { if (confirmCard?.origin === "quickAdd") setQuickAddModal(true); setConfirmCard(null); }}>← Voltar e editar</button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="confirm-not-found">
                      <span className="confirm-not-found-icon">🔍</span>
                      <h3>Carta não encontrada na Scryfall</h3>
                      <p>Não foi possível encontrar esta carta automaticamente. Você pode cadastrá-la assim mesmo ou voltar e verificar os dados.</p>
                    </div>
                    <div className="confirm-card-actions">
                      <button type="button" className="confirm-yes" onClick={handleConfirmCreate}>✓ Cadastrar assim mesmo</button>
                      <button type="button" className="confirm-no" onClick={() => { if (confirmCard?.origin === "quickAdd") setQuickAddModal(true); setConfirmCard(null); }}>← Voltar e editar</button>
                    </div>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* ── MODAL CONFIRMAÇÃO EM LOTE ── */}
      {batchConfirm && (
        <div className="modal-overlay" onClick={() => !batchCreating && setBatchConfirm(null)}>
          <div role="dialog" aria-modal="true" className="modal batch-confirm-modal" onClick={e => e.stopPropagation()}>
            {true && (
              <>
                <button className="modal-close" aria-label="Fechar" onClick={() => !batchCreating && setBatchConfirm(null)}>✕</button>
                <h2 className="batch-confirm-title">Confirmar cadastro em lote</h2>
                <p className="quick-add-hint">
                  {batchConfirm.filter(r => r.selected).length} de {batchConfirm.length} cartas selecionadas.
                  Desmarque as que não quer cadastrar.
                </p>

                <div className="batch-confirm-grid">
                  {batchConfirm.map((r, i) => (
                    <label
                      key={r.entry.id}
                      className={`batch-confirm-card${r.selected ? " selected" : ""}${!r.found ? " not-found" : ""}`}
                      title={r.found ? (r.card?.printed_name || r.card?.name || "") : "Carta não encontrada"}
                    >
                      <input
                        type="checkbox"
                        className="batch-confirm-check"
                        checked={r.selected}
                        onChange={() => setBatchConfirm(prev => prev.map((x, j) => j === i ? { ...x, selected: !x.selected } : x))}
                      />
                      <div className="batch-confirm-img-wrap">
                        {r.found && r.card?.image_url
                          ? <img src={r.card.image_url} alt={r.card.name} className="batch-confirm-img" loading="lazy" />
                          : <div className="batch-confirm-img-ph">?</div>
                        }
                        {r.selected && <span className="batch-confirm-check-badge">✓</span>}
                        {!r.found && <span className="batch-confirm-nf-badge">!</span>}
                      </div>
                      <div className="batch-confirm-info">
                        <span className="batch-confirm-name">
                          {r.found ? (r.card?.printed_name || r.card?.name || `${r.entry.set_code} #${r.entry.collection_number}`) : `${r.entry.set_code} #${r.entry.collection_number}`}
                        </span>
                        <span className="batch-confirm-set">{r.entry.set_code} #{r.entry.collection_number}</span>
                        {!r.found && <span className="batch-confirm-nf-label">Não encontrada</span>}
                      </div>
                    </label>
                  ))}
                </div>

                <div className="confirm-card-actions batch-confirm-actions">
                  <button
                    type="button"
                    className="confirm-yes"
                    disabled={batchCreating || batchConfirm.filter(r => r.selected).length === 0}
                    onClick={handleBatchCreate}
                  >
                    {batchCreating ? "Cadastrando…" : `✓ Cadastrar ${batchConfirm.filter(r => r.selected).length} carta(s)`}
                  </button>
                  <button type="button" className="confirm-no" disabled={batchCreating}
                    onClick={() => { setBatchConfirm(null); setQuickAddModal(true); setQuickAddTab("lote"); }}>
                    ← Voltar e editar
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ── MODAL ANOMALIAS DO DECK ── */}
      {deckAnomalyModal && (
        <div className="modal-overlay" onClick={() => setDeckAnomalyModal(false)}>
          <div role="dialog" aria-modal="true" className="modal anomaly-modal" onClick={(e) => e.stopPropagation()}>
            <button className="modal-close" aria-label="Fechar" onClick={() => setDeckAnomalyModal(false)}>✕</button>
            <h2 className="anomaly-modal-title">⚠️ Anomalias do deck</h2>
            <p className="anomaly-modal-sub">{managingDeck?.name}</p>
            <div className="anomaly-list">
              {deckAnomalies.map((a, i) => (
                <div key={i} className="anomaly-item">
                  <span className="anomaly-icon">{a.icon}</span>
                  <div className="anomaly-text">
                    <strong>{a.label}</strong>
                    <span>{a.detail}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL DECK BUILDER IA ── */}
      {deckBuilderModal && (
        <div className="modal-overlay" onClick={() => !deckBuilderLoading && !deckBuilderApproving && setDeckBuilderModal(false)}>
          <div role="dialog" aria-modal="true" className="modal deck-builder-modal" onClick={(e) => e.stopPropagation()}>
            <div className="deck-builder-modal-header">
              <h2>✨ Montar Deck com IA</h2>
              {!deckBuilderLoading && !deckBuilderApproving && (
                <button className="modal-close" aria-label="Fechar" onClick={() => setDeckBuilderModal(false)}>✕</button>
              )}
            </div>

            {/* ── STEP: config ── */}
            {deckBuilderStep === "config" && (
              <div className="db-config">
                <p className="deck-builder-meta">{total} carta{total !== 1 ? "s" : ""} sem deck serão analisadas</p>

                <div className="db-config-section">
                  <span className="db-config-label">Formato</span>
                  <div className="db-option-row">
                    {[
                      { id: "auto",       icon: "🤖", label: "Auto",       desc: "IA decide o melhor" },
                      { id: "casual60",   icon: "📄", label: "60 cartas",  desc: "Casual / Standard / Modern" },
                      { id: "commander",  icon: "👑", label: "Commander",  desc: "100 cartas singleton" },
                    ].map(f => (
                      <button key={f.id} type="button"
                        className={`db-option-btn${deckBuilderConfig.format === f.id ? " active" : ""}`}
                        onClick={() => setDeckBuilderConfig({ ...deckBuilderConfig, format: f.id })}>
                        <span className="db-option-icon">{f.icon}</span>
                        <strong>{f.label}</strong>
                        <small>{f.desc}</small>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="db-config-section">
                  <span className="db-config-label">Objetivo</span>
                  <div className="db-option-row">
                    {[
                      { id: "fun",          icon: "🎉", label: "Diversão",    desc: "Sinergias e combos divertidos" },
                      { id: "competitive",  icon: "⚔",  label: "Competitivo", desc: "Máxima eficiência" },
                    ].map(g => (
                      <button key={g.id} type="button"
                        className={`db-option-btn${deckBuilderConfig.goal === g.id ? " active" : ""}`}
                        onClick={() => setDeckBuilderConfig({ ...deckBuilderConfig, goal: g.id })}>
                        <span className="db-option-icon">{g.icon}</span>
                        <strong>{g.label}</strong>
                        <small>{g.desc}</small>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="db-config-section">
                  <span className="db-config-label">Cores preferidas <em>(opcional — deixe vazio para a IA escolher)</em></span>
                  <ManaColorPicker
                    value={deckBuilderConfig.colors}
                    onChange={(v) => setDeckBuilderConfig({ ...deckBuilderConfig, colors: v })}
                  />
                </div>

                <button type="button" className="db-run-btn" onClick={handleRunDeckBuilder}>
                  ✨ Analisar e Montar Deck →
                </button>
              </div>
            )}

            {/* ── STEP: loading ── */}
            {deckBuilderStep === "loading" && (
              <div className="eval-loading">
                <div className="eval-spinner">⚙</div>
                <p className="eval-loading-text">Montando o deck com IA…</p>
                <p className="eval-loading-sub">Analisando sinergias, curva de mana e estratégia. Pode levar alguns segundos.</p>
              </div>
            )}

            {/* ── STEP: result ── */}
            {deckBuilderStep === "result" && deckBuilderResult && (
              (deckBuilderResult.error || deckBuilderResult.error_ia) ? (
                <>
                  <div className="eval-empty">
                    <div className="eval-empty-icon">{deckBuilderResult.error_ia ? "🚫" : "⚠️"}</div>
                    <p>{deckBuilderResult.error_ia
                      ? `Não foi possível montar o deck: ${deckBuilderResult.error_ia}`
                      : deckBuilderResult.error}</p>
                  </div>
                  <div className="db-actions">
                    <button type="button" className="db-revaluate-btn" onClick={handleRevaluateDeck}>♻ Tentar com outros parâmetros</button>
                    <button type="button" className="db-reject-btn" onClick={() => setDeckBuilderModal(false)}>✕ Fechar</button>
                  </div>
                </>
              ) : (
                <>
                  {deckBuilderResult.deck_name && (
                    <div className="db-result-header">
                      <div className="db-deck-name-block">
                        <span className="db-deck-name-label">Deck sugerido</span>
                        <strong className="db-deck-name-value">{deckBuilderResult.deck_name}</strong>
                        {deckBuilderResult.deck_description && (
                          <p className="db-deck-desc">{deckBuilderResult.deck_description}</p>
                        )}
                      </div>
                      <div className="db-deck-meta">
                        {deckBuilderResult.deck_colors && (
                          <span className="db-deck-colors">
                            {deckBuilderResult.deck_colors.split(",").filter(Boolean).map(c => (
                              <img key={c} src={`/mana-icons/${({W:"white",U:"blue",B:"black",R:"red",G:"green",C:"incolour"}[c]||"incolour")}.svg`}
                                className="mana-icon" alt={c} style={{width:18,height:18}} />
                            ))}
                          </span>
                        )}
                        {deckBuilderResult.deck_commander && <span className="commander-badge">CMD</span>}
                        <span className="db-card-count">{deckBuilderResult.card_count} cartas analisadas</span>
                      </div>
                    </div>
                  )}

                  <div className="modal-divider" />

                  <div className="eval-content deck-builder-content">
                    {renderEvalMarkdown(deckBuilderResult.analysis)}
                  </div>

                  {deckBuilderResult.card_roles && (
                    <>
                      <div className="modal-divider" />
                      <div className="db-card-roles">
                        <h3 className="db-card-roles-title">Cartas no Deck</h3>
                        <div className="db-card-roles-list">
                          {(deckBuilderResult.card_roles.nao_terrenos || []).map((card) => (
                            <div key={card.nome} className="db-card-role-item">
                              <span className="db-card-role-name">{card.nome}</span>
                              <span className="db-card-role-papel">{card.papel}</span>
                            </div>
                          ))}
                        </div>
                        {deckBuilderResult.card_roles.terrenos?.total > 0 && (
                          <div className="db-terrenos-info">
                            <span className="db-terrenos-label">
                              Terrenos ({deckBuilderResult.card_roles.terrenos.total})
                            </span>
                            <span className="db-card-role-papel">{deckBuilderResult.card_roles.terrenos.motivo}</span>
                          </div>
                        )}
                      </div>
                    </>
                  )}

                  <div className="db-actions">
                    {deckBuilderResult.deck_list && (
                      <button type="button" className="db-approve-btn"
                        onClick={handleApproveDeck} disabled={deckBuilderApproving}>
                        {deckBuilderApproving ? "⏳ Criando deck…" : "✓ Aprovar e criar deck"}
                      </button>
                    )}
                    <button type="button" className="db-revaluate-btn" onClick={handleRevaluateDeck} disabled={deckBuilderApproving}>
                      ♻ Re-avaliar
                    </button>
                    <button type="button" className="db-reject-btn" onClick={() => setDeckBuilderModal(false)} disabled={deckBuilderApproving}>
                      ✕ Recusar
                    </button>
                  </div>
                </>
              )
            )}
          </div>
        </div>
      )}

      {/* ── MODAL EDITAR DECK ── */}
      {editDeckModal && (
        <div className="modal-overlay" onClick={() => setEditDeckModal(null)}>
          <div role="dialog" aria-modal="true" className="modal" onClick={(e) => e.stopPropagation()}>
            <button className="modal-close" aria-label="Fechar" onClick={() => setEditDeckModal(null)}>✕</button>
            <form className="edit-form" onSubmit={handleDeckUpdate}>
              <h2>Editar Deck</h2>
              <div className="edit-grid">
                <label>Nome *<input required value={editDeckModal.name} onChange={(e) => setEditDeckModal({ ...editDeckModal, name: e.target.value })} /></label>
                <label>
                  Código do set
                  <input value={editDeckModal.set_code || ""} onChange={(e) => setEditDeckModal({ ...editDeckModal, set_code: e.target.value })} placeholder="Ex: dmu, bro" />
                </label>
              </div>
              <label>Descrição<textarea value={editDeckModal.description || ""} onChange={(e) => setEditDeckModal({ ...editDeckModal, description: e.target.value })} /></label>
              <label className="checkbox-label">
                <input type="checkbox" checked={editDeckModal.commander || false} onChange={(e) => setEditDeckModal({ ...editDeckModal, commander: e.target.checked })} />
                Commander
              </label>
              <div className="color-picker">
                <span className="color-picker-label">Cores do deck</span>
                <div className="color-pips-row">
                  {MTG_COLORS.map(({ code, cls }) => (
                    <label key={code} className={`color-pip-check cp-${cls}${(editDeckModal.colors||"").split(",").filter(Boolean).includes(code) ? " selected" : ""}`}>
                      <input type="checkbox"
                        checked={(editDeckModal.colors||"").split(",").filter(Boolean).includes(code)}
                        onChange={() => setEditDeckModal({ ...editDeckModal, colors: toggleColor(editDeckModal.colors || "", code) })} />
                      {code}
                    </label>
                  ))}
                </div>
              </div>
              <DeckColorSelect value={editDeckModal.theme_color || ""} onChange={(v) => setEditDeckModal({ ...editDeckModal, theme_color: v })} />
              <label>
                Tipo do deck
                <select value={editDeckModal.deck_origin || "custom"} onChange={(e) => setEditDeckModal({ ...editDeckModal, deck_origin: e.target.value })}>
                  <option value="custom">🛠 Personalizado</option>
                  <option value="precon">📦 Pré-con (original)</option>
                  <option value="precon_modified">✂ Pré-con com alterações</option>
                </select>
              </label>
              <label>Cor da Deckbox
                <div className="deckbox-color-picker">
                  {["","preto","branco","vermelho","azul","verde","roxo","marrom","laranja","amarelo","cinza","rosa","transparente"].map(c => (
                    <button key={c} type="button"
                      className={`deckbox-swatch deckbox-swatch-${c || "none"}${(editDeckModal.deckbox_color || "") === c ? " selected" : ""}`}
                      title={c || "sem cor"}
                      onClick={() => setEditDeckModal({ ...editDeckModal, deckbox_color: c })}
                    >{c ? "" : "✕"}</button>
                  ))}
                </div>
              </label>
              <div className="modal-actions">
                <button type="button" onClick={() => setEditDeckModal(null)}>Cancelar</button>
                <button type="submit" className="save-btn">Salvar</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL IMPORTAR LISTA ── */}
      {listModal && (
        <div className="modal-overlay" onClick={() => { if (!listLoading) setListModal(false); }}>
          <div role="dialog" aria-modal="true" className="modal modal-import" onClick={(e) => e.stopPropagation()}>
            <button className="modal-close" aria-label="Fechar" onClick={() => { if (!listLoading) setListModal(false); }}>✕</button>
            <h2>Importar Lista de Cartas</h2>

            {listResult ? (
              <div className="import-result">
                <div className="import-result-icon">✓</div>
                <p><strong>{listResult.imported}</strong> cartas importadas com sucesso!</p>
                <p className="import-result-sub">{listResult.failed > 0 && <span>{listResult.failed} falhas · </span>}{listResult.total_from_api} cartas na lista · Deck: <em>{listResult.deck_name}</em></p>
                <div className="modal-actions">
                  <button type="button" onClick={() => { setListModal(false); setListResult(null); }}>Fechar</button>
                  <button type="button" className="save-btn" onClick={() => { setListResult(null); setListForm(EMPTY_LIST_FORM); }}>Importar outro</button>
                </div>
              </div>
            ) : (
              <form className="edit-form" onSubmit={handleImportList}>
                <div className="edit-grid">
                  <label>
                    Nome do deck *
                    <input required placeholder="Ex: Perrie, the Pulverizer" value={listForm.deck_name}
                      onChange={(e) => setListForm({ ...listForm, deck_name: e.target.value })} />
                  </label>
                  <label>
                    Código do set (opcional)
                    <input placeholder="Ex: ncc, dmu" value={listForm.set_code}
                      onChange={(e) => setListForm({ ...listForm, set_code: e.target.value.toLowerCase().trim() })} />
                  </label>
                </div>
                <label>
                  Idioma
                  <select value={listForm.language} onChange={(e) => setListForm({ ...listForm, language: e.target.value })}>
                    <option value="PT">Português (~15s para 100 cartas)</option>
                    <option value="EN">Inglês (~8s para 100 cartas)</option>
                  </select>
                </label>
                <label className="checkbox-label">
                  <input type="checkbox" checked={listForm.commander}
                    onChange={(e) => setListForm({ ...listForm, commander: e.target.checked })} />
                  Deck Commander
                </label>
                <div className="color-picker">
                  <span className="color-picker-label">Cores do deck</span>
                  <div className="color-pips-row">
                    {MTG_COLORS.map(({ code, cls }) => (
                      <label key={code} className={`color-pip-check cp-${cls}${(listForm.colors||"").split(",").filter(Boolean).includes(code) ? " selected" : ""}`}>
                        <input type="checkbox"
                          checked={(listForm.colors||"").split(",").filter(Boolean).includes(code)}
                          onChange={() => setListForm({ ...listForm, colors: toggleColor(listForm.colors, code) })} />
                        {code}
                      </label>
                    ))}
                  </div>
                </div>
                <DeckColorSelect value={listForm.theme_color} onChange={(v) => setListForm({ ...listForm, theme_color: v })} />
                <label>Descrição<textarea value={listForm.description} onChange={(e) => setListForm({ ...listForm, description: e.target.value })} /></label>
                <label>
                  Lista de cartas *
                  <textarea required rows={12} style={{ fontFamily: "monospace", fontSize: 12 }}
                    placeholder={"Commander\n1 Perrie, the Pulverizer\nCreatures (30)\n1 Aven Courier\n..."}
                    value={listForm.deck_list}
                    onChange={(e) => setListForm({ ...listForm, deck_list: e.target.value })} />
                </label>

                {listLoading && (
                  <div className="import-loading">
                    <span className="import-spinner" />
                    Importando cartas{listForm.language === "PT" ? " em PT…" : "…"} (buscando uma a uma no Scryfall)
                  </div>
                )}
                {listError && <p className="form-error">{listError}</p>}

                <div className="modal-actions">
                  <button type="button" onClick={() => setListModal(false)} disabled={listLoading}>Cancelar</button>
                  <button type="submit" className="save-btn" disabled={listLoading}>
                    {listLoading ? "Importando…" : "Importar"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ── MODAL IMPORTAR PRÉ-CON ── */}
      {importModal && (
        <div className="modal-overlay" onClick={() => { if (!importLoading) setImportModal(false); }}>
          <div role="dialog" aria-modal="true" className="modal modal-import" onClick={(e) => e.stopPropagation()}>
            <button className="modal-close" aria-label="Fechar" onClick={() => { if (!importLoading) setImportModal(false); }}>✕</button>
            <h2>Importar Pré-con</h2>

            {importResult ? (
              <div className="import-result">
                <div className="import-result-icon">✓</div>
                <p><strong>{importResult.imported}</strong> cartas importadas com sucesso!</p>
                <p className="import-result-sub">{importResult.failed > 0 && <span>{importResult.failed} falhas · </span>}{importResult.total_from_api} cartas no set · Deck: <em>{importResult.deck_name}</em></p>
                <div className="modal-actions">
                  <button type="button" onClick={() => { setImportModal(false); setImportResult(null); }}>Fechar</button>
                  <button type="button" className="save-btn" onClick={() => { setImportResult(null); setImportForm(EMPTY_IMPORT_FORM); }}>Importar outro</button>
                </div>
              </div>
            ) : (
              <form className="edit-form" onSubmit={handleImportPrecon}>
                <div className="edit-grid">
                  <label>
                    Código do set *
                    <input required placeholder="Ex: ncc, dmu, bro" value={importForm.set_code}
                      onChange={(e) => setImportForm({ ...importForm, set_code: e.target.value.toLowerCase().trim() })} />
                  </label>
                  <label>
                    Nome do deck *
                    <input required placeholder="Ex: New Capenna Commander" value={importForm.deck_name}
                      onChange={(e) => setImportForm({ ...importForm, deck_name: e.target.value })} />
                  </label>
                </div>
                <label>
                  Idioma
                  <select value={importForm.language} onChange={(e) => setImportForm({ ...importForm, language: e.target.value })}>
                    <option value="PT">Português (busca versão PT de cada carta)</option>
                    <option value="EN">Inglês (importação rápida)</option>
                  </select>
                </label>
                <label className="checkbox-label">
                  <input type="checkbox" checked={importForm.commander}
                    onChange={(e) => setImportForm({ ...importForm, commander: e.target.checked })} />
                  Deck Commander
                </label>
                <div className="color-picker">
                  <span className="color-picker-label">Cores do deck</span>
                  <div className="color-pips-row">
                    {MTG_COLORS.map(({ code, cls }) => (
                      <label key={code} className={`color-pip-check cp-${cls}${(importForm.colors||"").split(",").filter(Boolean).includes(code) ? " selected" : ""}`}>
                        <input type="checkbox"
                          checked={(importForm.colors||"").split(",").filter(Boolean).includes(code)}
                          onChange={() => setImportForm({ ...importForm, colors: toggleColor(importForm.colors, code) })} />
                        {code}
                      </label>
                    ))}
                  </div>
                </div>
                <DeckColorSelect value={importForm.theme_color} onChange={(v) => setImportForm({ ...importForm, theme_color: v })} />
                <label>Descrição<textarea value={importForm.description} onChange={(e) => setImportForm({ ...importForm, description: e.target.value })} /></label>

                {importLoading && (
                  <div className="import-loading">
                    <span className="import-spinner" />
                    Importando cartas{importForm.language === "PT" ? " em PT (pode levar ~30s)…" : "…"}
                  </div>
                )}
                {importError && <p className="form-error">{importError}</p>}

                <div className="modal-actions">
                  <button type="button" onClick={() => setImportModal(false)} disabled={importLoading}>Cancelar</button>
                  <button type="submit" className="save-btn" disabled={importLoading}>
                    {importLoading ? "Importando…" : "Importar"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* lore is rendered as a fixed overlay — see below */}

      {/* ── TELA DE ANÁLISE DE DECK ─────────────────────────────────────── */}
      {activeTab === "analyze" && (
        <section className="analyze-screen">

          {/* Config */}
          {analyzeStep === "config" && (
            <div className="az-config-wrap">
              <div className="az-config-card">
                <h2 className="az-title">🧬 Análise de Coleção</h2>
                <p className="az-subtitle">
                  A IA analisa <strong>toda a sua coleção</strong> e monta o deck mais competitivo possível para o formato escolhido — ignorando se as cartas já estão em outros decks.
                </p>

                {analyzeError && (
                  <div className="az-error">
                    <span>⚠</span> {analyzeError}
                    <button type="button" onClick={() => setAnalyzeError("")}>✕</button>
                  </div>
                )}

                <div className="az-section">
                  <span className="az-label">Formato</span>
                  <div className="az-options">
                    {[
                      { id: "auto",      icon: "🤖", label: "Auto",      desc: "A IA escolhe o melhor" },
                      { id: "commander", icon: "👑", label: "Commander",  desc: "100 cartas singleton" },
                      { id: "casual60",  icon: "🃏", label: "60 Cartas",  desc: "Deck padrão" },
                    ].map(f => (
                      <button key={f.id} type="button"
                        className={`az-opt${analyzeConfig.format === f.id ? " active" : ""}`}
                        onClick={() => setAnalyzeConfig({ ...analyzeConfig, format: f.id })}>
                        <span className="az-opt-icon">{f.icon}</span>
                        <span className="az-opt-label">{f.label}</span>
                        <span className="az-opt-desc">{f.desc}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="az-section">
                  <span className="az-label">Objetivo</span>
                  <div className="az-options">
                    {[
                      { id: "competitive", icon: "⚡", label: "Competitivo", desc: "Máxima eficiência" },
                      { id: "fun",         icon: "🎉", label: "Divertido",   desc: "Sinergias temáticas" },
                    ].map(g => (
                      <button key={g.id} type="button"
                        className={`az-opt${analyzeConfig.goal === g.id ? " active" : ""}`}
                        onClick={() => setAnalyzeConfig({ ...analyzeConfig, goal: g.id })}>
                        <span className="az-opt-icon">{g.icon}</span>
                        <span className="az-opt-label">{g.label}</span>
                        <span className="az-opt-desc">{g.desc}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="az-section">
                  <span className="az-label">Cores <em className="az-label-hint">(opcional — restringe identidade de cor)</em></span>
                  <div className="az-color-picker">
                    {[
                      { code: "W", label: "Branco", bg: "#f9fafb", fg: "#000" },
                      { code: "U", label: "Azul",   bg: "#3b82f6", fg: "#fff" },
                      { code: "B", label: "Preto",  bg: "#6b21a8", fg: "#fff" },
                      { code: "R", label: "Vermelho", bg: "#dc2626", fg: "#fff" },
                      { code: "G", label: "Verde",  bg: "#16a34a", fg: "#fff" },
                    ].map(({ code, label, bg, fg }) => {
                      const selected = analyzeConfig.colors.split(",").filter(Boolean).includes(code);
                      return (
                        <button key={code} type="button" title={label}
                          className={`az-color-btn${selected ? " active" : ""}`}
                          style={{ "--c-bg": bg, "--c-fg": fg }}
                          onClick={() => {
                            const cur = analyzeConfig.colors ? analyzeConfig.colors.split(",").filter(Boolean) : [];
                            const next = selected ? cur.filter(c => c !== code) : [...cur, code];
                            setAnalyzeConfig({ ...analyzeConfig, colors: next.join(",") });
                          }}>
                          {code}
                        </button>
                      );
                    })}
                    {analyzeConfig.colors && (
                      <button type="button" className="az-color-clear"
                        onClick={() => setAnalyzeConfig({ ...analyzeConfig, colors: "" })}>
                        Limpar
                      </button>
                    )}
                  </div>
                </div>

                <button type="button" className="az-run-btn" onClick={handleAnalyzeDeck}>
                  🧬 Analisar Coleção
                </button>
              </div>
            </div>
          )}

          {/* Loading */}
          {analyzeStep === "loading" && (
            <div className="az-loading">
              <div className="az-loading-orb"></div>
              <p className="az-loading-title">Analisando sua coleção…</p>
              <p className="az-loading-sub">A IA está avaliando todas as cartas e montando o deck ideal.<br/>Isso pode levar 1–3 minutos.</p>
            </div>
          )}

          {/* Result */}
          {analyzeStep === "result" && analyzeResult && (
            <div className="az-result">

              {/* Deck header */}
              <div className="az-deck-header">
                <div className="az-deck-info">
                  <h2 className="az-deck-name">{analyzeResult.deck_name || "Deck Sugerido"}</h2>
                  <div className="az-deck-meta">
                    {analyzeResult.deck_commander && <span className="az-badge az-badge-cmd">👑 Commander</span>}
                    {analyzeResult.deck_colors && analyzeResult.deck_colors.split(",").map(c => (
                      <span key={c} className={`az-color-pip az-pip-${c.trim().toLowerCase()}`}>{c.trim()}</span>
                    ))}
                    <span className="az-badge">{analyzeResult.card_count} cartas na coleção analisadas</span>
                    {analyzeResult.selected_cards && <span className="az-badge az-badge-sel">✓ {analyzeResult.selected_cards.length} selecionadas</span>}
                    {analyzeResult.rejected_cards && <span className="az-badge az-badge-rej">✗ {analyzeResult.rejected_cards.length} descartadas</span>}
                  </div>
                  {analyzeResult.deck_description && <p className="az-deck-desc">{analyzeResult.deck_description}</p>}
                </div>
                <button type="button" className="az-restart-btn" onClick={() => { setAnalyzeStep("config"); setAnalyzeResult(null); }}>
                  ↩ Nova Análise
                </button>
              </div>

              {/* Inner tabs */}
              <div className="az-inner-tabs">
                <button type="button" className={`az-inner-tab${analyzeInnerTab === "selected" ? " active" : ""}`} onClick={() => setAnalyzeInnerTab("selected")}>
                  ✓ Selecionadas <span className="az-tab-count">{analyzeResult.selected_cards?.length ?? 0}</span>
                </button>
                <button type="button" className={`az-inner-tab${analyzeInnerTab === "rejected" ? " active" : ""}`} onClick={() => setAnalyzeInnerTab("rejected")}>
                  ✗ Descartadas <span className="az-tab-count">{analyzeResult.rejected_cards?.length ?? 0}</span>
                </button>
                <button type="button" className={`az-inner-tab${analyzeInnerTab === "list" ? " active" : ""}`} onClick={() => setAnalyzeInnerTab("list")}>
                  📋 Lista do Deck
                </button>
                <button type="button" className={`az-inner-tab${analyzeInnerTab === "analysis" ? " active" : ""}`} onClick={() => setAnalyzeInnerTab("analysis")}>
                  📊 Análise
                </button>
              </div>

              {/* Selected cards */}
              {analyzeInnerTab === "selected" && (
                <div className="az-cards-panel">
                  {analyzeResult.lands && (
                    <div className="az-lands-row">
                      <span className="az-lands-icon">🌲</span>
                      <span className="az-lands-count">{analyzeResult.lands.total} terrenos</span>
                      <span className="az-lands-reason">{analyzeResult.lands.motivo}</span>
                    </div>
                  )}
                  <div className="az-cards-grid">
                    {(analyzeResult.selected_cards || []).map((card, i) => (
                      <div key={i} className="az-card-item">
                        <div className="az-card-top">
                          <span className="az-card-name">{card.nome}</span>
                          <span className="az-card-role az-role">{card.papel}</span>
                        </div>
                        <div className="az-card-mid">
                          {card.conjunto && <span className="az-card-set">{card.conjunto} #{card.numero}</span>}
                          {card.copias_usadas > 0 && <span className="az-card-copies">×{card.copias_usadas}</span>}
                        </div>
                        {card.motivo && <p className="az-card-reason">{card.motivo}</p>}
                      </div>
                    ))}
                    {(!analyzeResult.selected_cards || analyzeResult.selected_cards.length === 0) && (
                      <p className="az-empty">Nenhuma carta selecionada retornada.</p>
                    )}
                  </div>
                </div>
              )}

              {/* Rejected cards */}
              {analyzeInnerTab === "rejected" && (
                <div className="az-cards-panel">
                  <div className="az-rejected-list">
                    {(analyzeResult.rejected_cards || []).map((card, i) => (
                      <div key={i} className="az-rejected-item">
                        <div className="az-rejected-top">
                          <span className="az-card-name">{card.nome}</span>
                          {card.papel && <span className="az-card-role az-role az-role-rej">{card.papel}</span>}
                        </div>
                        {card.motivo && <p className="az-card-reason az-reason-rej">{card.motivo}</p>}
                      </div>
                    ))}
                    {(!analyzeResult.rejected_cards || analyzeResult.rejected_cards.length === 0) && (
                      <p className="az-empty">Nenhuma carta descartada registrada.</p>
                    )}
                  </div>
                </div>
              )}

              {/* Deck list */}
              {analyzeInnerTab === "list" && (
                <div className="az-cards-panel az-list-panel">
                  <div className="az-list-actions">
                    <button type="button" className="az-copy-btn"
                      onClick={() => navigator.clipboard.writeText(analyzeResult.deck_list || "")}>
                      📋 Copiar Lista
                    </button>
                  </div>
                  <pre className="az-deck-list">{analyzeResult.deck_list}</pre>
                </div>
              )}

              {/* Analysis */}
              {analyzeInnerTab === "analysis" && (
                <div className="az-cards-panel az-analysis-panel">
                  <div className="eval-content">{renderEvalMarkdown(analyzeResult.analysis)}</div>
                </div>
              )}

            </div>
          )}
        </section>
      )}

      {/* ── DASHBOARD DE ESTATÍSTICAS ───────────────────────────────────── */}
      {activeTab === "stats" && (
        <section className="stats-dashboard">
          <div className="stats-dash-header">
            <h2>📊 Estatísticas da Coleção</h2>
            <button type="button" className="stats-dash-refresh" onClick={loadStats} disabled={dashLoading}>
              {dashLoading ? "⟳ Carregando…" : "↺ Atualizar"}
            </button>
          </div>

          {dashLoading && !statsData && (
            <div className="stats-dash-loading">
              <div className="eval-spinner">⚙</div>
              <p>Calculando estatísticas…</p>
            </div>
          )}

          {statsData && (() => {
            const totalUnique = statsData.unique_cards || 0;
            const totalQty = statsData.total_quantity || 0;
            const totalValue = statsData.estimated_value_usd || 0;
            const foilQty = statsData.foil_quantity || 0;
            const byRarity = statsData.by_rarity || [];
            const byColor = statsData.by_color || [];

            const rarityLabel = { M: "Míticas", R: "Raras", U: "Incomuns", C: "Comuns", L: "Terrenos", T: "Tokens", "?": "Sem rarity" };
            const rarityColor = { M: "#e87b00", R: "#c89b3c", U: "#8ab4d4", C: "#b0acaa", L: "#6db86d", T: "#a07cd0", "?": "#666" };
            const colorHex = { W: "#f0e8c8", U: "#3a86d4", B: "#b0a0c8", R: "#e04830", G: "#2ea850", Multi: "#c89b3c", C: "#909090" };
            const colorLabel = { W: "Branco", U: "Azul", B: "Preto", R: "Vermelho", G: "Verde", Multi: "Multi", C: "Incolor" };

            const maxRarityQty = Math.max(...byRarity.map(r => r.quantity || 0), 1);
            const maxColorCnt = Math.max(...byColor.map(c => c.count || 0), 1);

            const topDecks = [...statsDecks]
              .filter(d => d.estimated_value_usd > 0)
              .sort((a, b) => b.estimated_value_usd - a.estimated_value_usd)
              .slice(0, 8);
            const maxDeckVal = Math.max(...topDecks.map(d => d.estimated_value_usd), 1);

            const battleDecks = [...statsDecks]
              .filter(d => d.battle_total > 0)
              .sort((a, b) => b.battle_total - a.battle_total)
              .slice(0, 8);

            return (
              <>
                {/* Tiles */}
                <div className="stats-tiles">
                  <div className="stats-tile">
                    <span className="stats-tile-num">{totalQty.toLocaleString("pt-BR")}</span>
                    <span className="stats-tile-label">Cartas (cópias)</span>
                  </div>
                  <div className="stats-tile">
                    <span className="stats-tile-num">{totalUnique.toLocaleString("pt-BR")}</span>
                    <span className="stats-tile-label">Únicas</span>
                  </div>
                  <div className="stats-tile stats-tile-gold">
                    <span className="stats-tile-num">US$ {totalValue.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                    <span className="stats-tile-label">Valor estimado</span>
                  </div>
                  <div className="stats-tile">
                    <span className="stats-tile-num">{foilQty.toLocaleString("pt-BR")}</span>
                    <span className="stats-tile-label">Foils</span>
                  </div>
                  <div className="stats-tile">
                    <span className="stats-tile-num">{statsDecks.length}</span>
                    <span className="stats-tile-label">Decks</span>
                  </div>
                </div>

                <div className="stats-charts-row">
                  {/* Raridades */}
                  {byRarity.length > 0 && (
                    <div className="stats-chart-card">
                      <h3 className="stats-chart-title">Distribuição por Raridade</h3>
                      <div className="stats-bar-list">
                        {byRarity.map(r => (
                          <div key={r.rarity} className="stats-bar-row">
                            <span className="stats-bar-label" style={{ color: rarityColor[r.rarity] || "#aaa" }}>
                              {rarityLabel[r.rarity] || r.rarity}
                            </span>
                            <div className="stats-bar-track">
                              <div className="stats-bar-fill"
                                style={{ width: `${Math.round((r.quantity / maxRarityQty) * 100)}%`, background: rarityColor[r.rarity] || "#aaa" }} />
                            </div>
                            <span className="stats-bar-val">{(r.quantity || 0).toLocaleString("pt-BR")}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Cores */}
                  {byColor.length > 0 && (
                    <div className="stats-chart-card">
                      <h3 className="stats-chart-title">Cartas por Cor</h3>
                      <div className="stats-bar-list">
                        {byColor.map(c => (
                          <div key={c.color} className="stats-bar-row">
                            <span className="stats-bar-label" style={{ color: colorHex[c.color] || "#aaa" }}>
                              {colorLabel[c.color] || c.color}
                            </span>
                            <div className="stats-bar-track">
                              <div className="stats-bar-fill"
                                style={{ width: `${Math.round((c.count / maxColorCnt) * 100)}%`, background: colorHex[c.color] || "#aaa" }} />
                            </div>
                            <span className="stats-bar-val">{(c.count || 0).toLocaleString("pt-BR")}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="stats-charts-row">
                  {/* Top decks por valor */}
                  {topDecks.length > 0 && (
                    <div className="stats-chart-card">
                      <h3 className="stats-chart-title">Top Decks por Valor</h3>
                      <div className="stats-bar-list">
                        {topDecks.map((d, i) => (
                          <div key={d.id} className="stats-bar-row">
                            <span className="stats-bar-label stats-bar-label-deck" title={d.name}>
                              {["🥇","🥈","🥉","4️⃣","5️⃣","6️⃣","7️⃣","8️⃣"][i]} {d.name.length > 18 ? d.name.slice(0, 17) + "…" : d.name}
                            </span>
                            <div className="stats-bar-track">
                              <div className="stats-bar-fill stats-bar-gold"
                                style={{ width: `${Math.round((d.estimated_value_usd / maxDeckVal) * 100)}%` }} />
                            </div>
                            <span className="stats-bar-val">US$ {d.estimated_value_usd.toFixed(0)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Desempenho por deck */}
                  {battleDecks.length > 0 && (
                    <div className="stats-chart-card">
                      <h3 className="stats-chart-title">Desempenho em Batalhas</h3>
                      <div className="stats-bar-list">
                        {battleDecks.map(d => {
                          const total = d.battle_total || 1;
                          const wPct = Math.round((d.battle_wins / total) * 100);
                          const lPct = Math.round((d.battle_losses / total) * 100);
                          const dPct = 100 - wPct - lPct;
                          return (
                            <div key={d.id} className="stats-bar-row">
                              <span className="stats-bar-label stats-bar-label-deck" title={d.name}>
                                {d.name.length > 18 ? d.name.slice(0, 17) + "…" : d.name}
                              </span>
                              <div className="stats-bar-track stats-bar-stacked">
                                {wPct > 0 && <div className="stats-bar-seg stats-seg-win" style={{ width: `${wPct}%` }} title={`${d.battle_wins}V`} />}
                                {lPct > 0 && <div className="stats-bar-seg stats-seg-loss" style={{ width: `${lPct}%` }} title={`${d.battle_losses}D`} />}
                                {dPct > 0 && <div className="stats-bar-seg stats-seg-draw" style={{ width: `${dPct}%` }} title={`${d.battle_draws}E`} />}
                              </div>
                              <span className="stats-bar-val stats-wl-val">
                                <span className="stats-seg-win">{d.battle_wins}V</span> <span className="stats-seg-loss">{d.battle_losses}D</span>
                              </span>
                            </div>
                          );
                        })}
                        <div className="stats-wl-legend">
                          <span className="stats-seg-win">■ Vitórias</span>
                          <span className="stats-seg-loss">■ Derrotas</span>
                          <span className="stats-seg-draw">■ Empates</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </>
            );
          })()}
        </section>
      )}

      {activeTab === "collection" && <section className="card list-section collection-full">
        {/* ── LISTA ── */}
          <div className="list-header">
            <div className="list-header-top">
              <h2>Minha coleção <span className="total-badge">{totalQuantity} cartas</span><span className="unique-badge">{total} únicas</span>{stats?.estimated_value_usd > 0 && (
                  <span className="collection-value-badge" title="Valor estimado da coleção">
                    💰 ${stats.estimated_value_usd.toFixed(2)}
                    {usdToBrl ? <span className="collection-value-brl"> ≈R${Math.round(stats.estimated_value_usd * usdToBrl)}</span> : null}
                  </span>
                )}</h2>
              <div className="toolbar-group">
                <button type="button" className="quick-add-btn-toolbar" onClick={() => setQuickAddModal(true)}>
                  ✦ Cadastrar Carta
                </button>
                <button type="button" className="tokens-tab-btn" onClick={() => setActiveTab("tokens")}>
                  🎭 Tokens
                </button>
                <button type="button" className="storage-mgr-btn" onClick={() => setStorageModal(true)}>
                  📦 Armazenamento
                </button>
                <button type="button" className={`stats-toggle-btn${statsOpen ? " active" : ""}`} onClick={handleOpenStats}>
                  📊 Stats
                </button>
                <DropdownMenu
                  label={priceRefreshing ? "⏳…" : "🔄 Atualizar"}
                  open={openMenu === "update"}
                  onToggle={() => setOpenMenu(openMenu === "update" ? null : "update")}
                  items={[
                    { label: "💰 Todos os preços", onClick: handleRefreshPrices, disabled: priceRefreshing },
                    { label: "💰 Só faltantes", onClick: handleRefreshMissingPrices, disabled: priceRefreshing },
                    { separator: true },
                    { label: "🖼 Imagens", onClick: handleRefreshImages, disabled: priceRefreshing },
                  ]}
                />
                <DropdownMenu
                  label={viewMode === "grid" ? "⊞ Exibição" : "☰ Exibição"}
                  open={openMenu === "view"}
                  onToggle={() => setOpenMenu(openMenu === "view" ? null : "view")}
                  items={[
                    { label: "☰ Lista", active: viewMode === "list", onClick: () => { setViewMode("list"); localStorage.setItem("card-view-mode", "list"); } },
                    { label: "⊞ Grid", active: viewMode === "grid", onClick: () => { setViewMode("grid"); localStorage.setItem("card-view-mode", "grid"); } },
                  ]}
                />
                <DropdownMenu
                  label="↓ Exportar"
                  open={openMenu === "export"}
                  onToggle={() => setOpenMenu(openMenu === "export" ? null : "export")}
                  items={[
                    { label: "↓ CSV", onClick: handleExportCSV },
                    { label: "↓ XLSX", onClick: handleExportXLSX },
                    { separator: true },
                    { label: pdfExporting ? "⏳ Gerando PDF…" : "🖨 PDF de cartas (com imagens)", onClick: handleExportCardsPDF, disabled: pdfExporting },
                    { label: pdfExporting ? "⏳ Gerando PDF…" : "📄 Lista PDF (download direto)", onClick: handleExportListPDF, disabled: pdfExporting },
                  ]}
                />
              </div>
            </div>
            {priceRefreshResult && (
              <div className={`price-refresh-banner${priceRefreshResult.error ? " error" : ""}`}>
                {priceRefreshResult.error
                  ? `⚠ Erro: ${priceRefreshResult.error}`
                  : priceRefreshResult._type === "images"
                    ? `✓ ${priceRefreshResult.updated} imagens atualizadas · ${priceRefreshResult.skipped} sem dados · total: ${priceRefreshResult.total}`
                    : priceRefreshResult._type === "missing"
                    ? `✓ ${priceRefreshResult.updated} preços faltantes preenchidos · ${priceRefreshResult.skipped} sem dados na Scryfall · total: ${priceRefreshResult.total}`
                    : `✓ ${priceRefreshResult.updated} preços atualizados · ${priceRefreshResult.skipped} sem dados · total: ${priceRefreshResult.total}`
                }
                <button type="button" className="banner-close" aria-label="Fechar aviso" onClick={() => setPriceRefreshResult(null)}>✕</button>
              </div>
            )}
            {statsOpen && <StatsPanel stats={stats} loading={statsLoading} />}
            <input
              className="search-input"
              type="search"
              placeholder="Buscar por nome, coleção, nº, cor, tipo..."
              value={search}
              onChange={handleSearchChange}
            />
            {/* ── Filtros salvos ── */}
            {savedFilters.length > 0 && (
              <div className="saved-filters-bar">
                <span className="saved-filters-label">Filtros:</span>
                {savedFilters.map((f, i) => (
                  <span key={i} className="saved-filter-chip">
                    <button type="button" className="saved-filter-apply" onClick={() => applySavedFilter(f)}>{f.name}</button>
                    <button type="button" className="saved-filter-del" title="Remover" onClick={() => deleteSavedFilter(i)}>✕</button>
                  </span>
                ))}
              </div>
            )}
            <div className="filter-panel">
              {/* Linha do cabeçalho: counter + toggle + selecionar + salvar */}
              <div className="filter-panel-header">
                <span className="filter-result-count">
                  <strong>{total.toLocaleString("pt-BR")}</strong> carta{total !== 1 ? "s" : ""}{" "}
                  <span className="filter-qty-sub">· {totalQuantity.toLocaleString("pt-BR")} cópia{totalQuantity !== 1 ? "s" : ""}</span>
                </span>
                <div className="filter-panel-actions">
                  <button
                    type="button"
                    className={`filter-select select-mode-btn${selectMode ? " active" : ""}`}
                    onClick={() => { if (selectMode) exitSelectMode(); else setSelectMode(true); }}
                    title="Modo de seleção múltipla"
                  >
                    {selectMode ? `✓ ${selectedCards.size}` : "☐ Selecionar"}
                  </button>
                  <button
                    type="button"
                    className={`filter-toggle-btn${filtersExpanded ? " active" : ""}${hasActiveFilters ? " has-active" : ""}`}
                    onClick={() => setFiltersExpanded(v => !v)}
                    title={filtersExpanded ? "Recolher filtros" : "Expandir filtros"}
                  >
                    ⚙ Filtros{hasActiveFilters ? ` (${[filterDeck,filterFoil,filterFullArt,filterRarity,filterType,filterSubtype,filterCondition,filterLang,filterPrerelease,filterProxy,filterCommander,filterPriced].filter(Boolean).length})` : ""}
                    {filtersExpanded ? " ▲" : " ▼"}
                  </button>
                  {hasActiveFilters && (
                    <button type="button" className="filter-select save-filter-btn" onClick={() => setShowSaveFilter(v => !v)} title="Salvar este filtro">💾</button>
                  )}
                </div>
              </div>

              {/* Painel expansível de filtros */}
              {filtersExpanded && (
                <div className="filter-panel-body">
                  {/* Linha 1: Deck, Foil, Raridade, Tipo */}
                  <div className="filter-row">
                    <div className="filter-group">
                      <label className="filter-group-label">Deck</label>
                      <select className="filter-select" value={filterDeck} onChange={(e) => { setFilterDeck(e.target.value); setPage(1); }}>
                        <option value="">Todos</option>
                        <option value="0">Sem deck</option>
                        {decks.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                      </select>
                    </div>
                    <div className="filter-group">
                      <label className="filter-group-label">Foil</label>
                      <select className="filter-select" value={filterFoil} onChange={(e) => { setFilterFoil(e.target.value); setPage(1); }}>
                        <option value="">Todas</option>
                        <option value="1">✦ Somente Foil</option>
                      </select>
                    </div>
                    <div className="filter-group">
                      <label className="filter-group-label">Raridade</label>
                      <select className="filter-select" value={filterRarity} onChange={(e) => { setFilterRarity(e.target.value); setPage(1); }}>
                        <option value="">Todas</option>
                        <option value="L">🌿 Land</option>
                        <option value="C">◆ Common</option>
                        <option value="U">◈ Uncommon</option>
                        <option value="R">◇ Rare</option>
                        <option value="M">★ Mythic</option>
                        <option value="T">◉ Token</option>
                      </select>
                    </div>
                    <div className="filter-group filter-group-wide">
                      <label className="filter-group-label">Tipo</label>
                      <select className="filter-select" value={filterType} onChange={(e) => { setFilterType(e.target.value); setPage(1); }}>
                        <option value="">Todos</option>
                        <optgroup label="── Básicos ──">
                          <option value="Creature">Criatura</option>
                          <option value="Instant">Instantâneo</option>
                          <option value="Sorcery">Feitiço</option>
                          <option value="Enchantment">Encantamento</option>
                          <option value="Artifact">Artefato</option>
                          <option value="Land">Terreno</option>
                          <option value="Planeswalker">Planeswalker</option>
                          <option value="Battle">Batalha</option>
                        </optgroup>
                        <optgroup label="── Criaturas ──">
                          <option value="Legendary Creature">Criatura Lendária</option>
                          <option value="Artifact Creature">Criatura Artefato</option>
                          <option value="Enchantment Creature">Criatura Encantamento</option>
                        </optgroup>
                        <optgroup label="── Artefatos ──">
                          <option value="Legendary Artifact">Artefato Lendário</option>
                          <option value="Equipment">Equipamento</option>
                          <option value="Vehicle">Veículo</option>
                        </optgroup>
                        <optgroup label="── Encantamentos ──">
                          <option value="Legendary Enchantment">Encantamento Lendário</option>
                        </optgroup>
                        <optgroup label="── Planeswalkers ──">
                          <option value="Legendary Planeswalker">Planeswalker Lendário</option>
                        </optgroup>
                        <optgroup label="── Terrenos ──">
                          <option value="Basic Land">Terreno Básico</option>
                          <option value="Nonbasic Land">Terreno Não Básico</option>
                          <option value="Legendary Land">Terreno Lendário</option>
                          <option value="Artifact Land">Terreno Artefato</option>
                        </optgroup>
                        <optgroup label="── Outros ──">
                          <option value="Legendary">Lendário (qualquer)</option>
                          <option value="Token">Token</option>
                        </optgroup>
                      </select>
                    </div>
                  </div>

                  {/* Linha 2: Condição, Idioma, Estirpe, Pré-release, Proxy, Commander, Preço */}
                  <div className="filter-row">
                    <div className="filter-group">
                      <label className="filter-group-label">Condição</label>
                      <select className="filter-select" value={filterCondition} onChange={(e) => { setFilterCondition(e.target.value); setPage(1); }}>
                        <option value="">Todas</option>
                        <option value="mint">Mint</option>
                        <option value="near_mint">Near Mint</option>
                        <option value="played">Played</option>
                        <option value="damaged">Damaged</option>
                      </select>
                    </div>
                    <div className="filter-group">
                      <label className="filter-group-label">Idioma</label>
                      <select className="filter-select" value={filterLang} onChange={(e) => { setFilterLang(e.target.value); setPage(1); }}>
                        <option value="">Todos</option>
                        <option value="EN">🇺🇸 EN</option>
                        <option value="PT">🇧🇷 PT</option>
                        <option value="JP">🇯🇵 JP</option>
                        <option value="ES">🇪🇸 ES</option>
                        <option value="FR">🇫🇷 FR</option>
                        <option value="DE">🇩🇪 DE</option>
                      </select>
                    </div>
                    <div className="filter-group filter-group-wide">
                      <label className="filter-group-label">Estirpe</label>
                      <input
                        type="search"
                        list="subtype-list"
                        className="filter-select"
                        placeholder="Ex: Elf, Zombie, Dragon…"
                        value={filterSubtype}
                        onChange={e => { setFilterSubtype(e.target.value); setPage(1); }}
                      />
                      <datalist id="subtype-list">
                        {subtypeOptions.map(s => <option key={s} value={s} />)}
                      </datalist>
                    </div>
                    <div className="filter-group">
                      <label className="filter-group-label">Pré-release</label>
                      <select className="filter-select" value={filterPrerelease} onChange={(e) => { setFilterPrerelease(e.target.value); setPage(1); }}>
                        <option value="">Todos</option>
                        <option value="1">✦ Somente</option>
                        <option value="0">Excluir</option>
                      </select>
                    </div>
                    <div className="filter-group">
                      <label className="filter-group-label">Proxy</label>
                      <select className="filter-select" value={filterProxy} onChange={(e) => { setFilterProxy(e.target.value); setPage(1); }}>
                        <option value="">Todos</option>
                        <option value="1">⚠ Somente</option>
                        <option value="0">Excluir</option>
                      </select>
                    </div>
                    <div className="filter-group">
                      <label className="filter-group-label">Commander</label>
                      <select className="filter-select" value={filterCommander} onChange={(e) => { setFilterCommander(e.target.value); setPage(1); }}>
                        <option value="">Todos</option>
                        <option value="1">★ Somente</option>
                      </select>
                    </div>
                    <div className="filter-group">
                      <label className="filter-group-label">Preço</label>
                      <select className="filter-select" value={filterPriced} onChange={(e) => { setFilterPriced(e.target.value); setPage(1); }}>
                        <option value="">Todos</option>
                        <option value="priced">💰 Com preço</option>
                        <option value="unpriced">— Sem preço</option>
                      </select>
                    </div>
                  </div>

                  {/* Limpar filtros */}
                  {hasActiveFilters && (
                    <div className="filter-row filter-clear-row">
                      <button type="button" className="filter-clear-all-btn" onClick={() => {
                        setFilterDeck(""); setFilterFoil(""); setFilterFullArt(false);
                        setFilterRarity(""); setFilterColors(""); setFilterType(""); setFilterSubtype("");
                        setFilterCondition(""); setFilterLang(""); setFilterPrerelease("");
                        setFilterProxy(""); setFilterCommander(""); setFilterPriced("");
                        setSearch(""); setPage(1);
                      }}>✕ Limpar todos os filtros</button>
                    </div>
                  )}
                </div>
              )}
            </div>
            {showSaveFilter && (
              <div className="save-filter-row">
                <input
                  type="text"
                  className="save-filter-input"
                  placeholder="Nome do filtro (ex: Rares foil DMU)…"
                  value={saveFilterName}
                  onChange={e => setSaveFilterName(e.target.value)}
                  onKeyDown={e => { if (e.key === "Enter") saveCurrentFilter(); if (e.key === "Escape") setShowSaveFilter(false); }}
                  autoFocus
                />
                <button type="button" className="save-filter-confirm" onClick={saveCurrentFilter} disabled={!saveFilterName.trim()}>Salvar</button>
                <button type="button" className="save-filter-cancel" onClick={() => setShowSaveFilter(false)}>✕</button>
              </div>
            )}
            {availableColors.length > 0 && (
              <div className="color-filter-bar">
                <button
                  type="button"
                  className={`color-filter-chip${filterColors === "" ? " active" : ""}`}
                  onClick={() => { setFilterColors(""); setPage(1); }}
                >
                  Todas
                </button>
                {availableColors.map((combo) => {
                  const isActive = filterColors === combo.codes;
                  const isNone = combo.codes === "none";
                  const codes = isNone ? [] : combo.codes.split(",").filter(Boolean);
                  return (
                    <button
                      key={combo.codes}
                      type="button"
                      className={`color-filter-chip${isActive ? " active" : ""}${isNone ? " no-color" : ""}`}
                      title={`${isNone ? "Sem cor" : combo.codes} — ${combo.count} carta${combo.count !== 1 ? "s" : ""}`}
                      aria-label={`${isNone ? "Sem cor" : `Cor ${combo.codes}`} — ${combo.count} carta${combo.count !== 1 ? "s" : ""}`}
                      aria-pressed={isActive}
                      onClick={() => { setFilterColors(isActive ? "" : combo.codes); setPage(1); }}
                    >
                      {isNone
                        ? <span className="color-filter-none-icon">?</span>
                        : codes.map((c) => (
                            <img key={c} src={`/mana-icons/${MTG_CODE_TO_ICON[c] || "incolour"}.svg`}
                              className="mana-icon" alt={c} />
                          ))
                      }
                      <span className="color-filter-count">{combo.count}</span>
                    </button>
                  );
                })}
              </div>
            )}
            {filterDeck === "0" && filterFoil === "" && filterRarity === "" && (
              <button type="button" className="deck-builder-btn" onClick={handleSuggestDecks}>
                <span className="deck-builder-btn-shine" />
                ✨ Montar Deck com IA
                <span className="deck-builder-btn-sub">Analisar {total} carta{total !== 1 ? "s" : ""} sem deck</span>
              </button>
            )}
            <div className="sort-bar">
              {SORT_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={`sort-btn${sort === opt.value ? " active" : ""}`}
                  onClick={() => handleSort(opt.value)}
                  title={sort === opt.value ? (order === "asc" ? "Clique para inverter; mais um clique volta ao padrão" : "Clique para voltar ao padrão") : `Ordenar por ${opt.label}`}
                >
                  {opt.label}{orderIcon(opt.value)}
                </button>
              ))}
              {sort !== DEFAULT_SORT && (
                <button
                  type="button"
                  className="sort-btn sort-reset-btn"
                  onClick={resetSort}
                  title="Voltar à ordenação padrão (Recentes)"
                >
                  ✕ Limpar
                </button>
              )}
            </div>
          </div>

          {viewMode === "grid" ? (
            <div className="cards-grid">
              {cards.map((card, index) => (
                <div
                  key={card.id}
                  className={`card-grid-item item-r-${(card.rarity || "x").toLowerCase()} ${colorGlowClass(card.colors)} ${cardTypeClass(card.type)}${card.foil ? " is-foil" : ""}${card.full_art ? " is-full-art" : ""}${card.double_faced ? " is-dfc" : ""}${card.proxy ? " is-proxy" : ""}${selectMode && selectedCards.has(card.id) ? " card-selected" : ""}${duplicateIds.has(card.id) ? " card-has-dup" : ""}`}
                  style={{ '--i': index % 16 }}
                  onClick={(e) => selectMode ? handleCardSelect(card.id, index, e) : handleDetails(card.id)}
                  title={card.name}
                >
                  {(() => {
                    const flipped = flippedCards.has(card.id);
                    const showImg = (card.double_faced && flipped && card.image_url_back) ? card.image_url_back : card.image_url;
                    return showImg
                      ? <img src={showImg} alt={card.name} loading="lazy" className="card-grid-img" />
                      : <div className="card-grid-placeholder">
                          <CardColorIcons card={card} />
                          <span className="card-grid-placeholder-name">{card.name}</span>
                        </div>;
                  })()}
                  {selectMode && (
                    <div className={`card-select-check${selectedCards.has(card.id) ? " checked" : ""}`}
                      onClick={(e) => handleCardSelect(card.id, index, e)}>
                      {selectedCards.has(card.id) ? "✓" : ""}
                    </div>
                  )}
                  {!selectMode && card.quantity > 1 && (
                    <div className="card-qty-badge" title={`${card.quantity} cópias`}>×{card.quantity}</div>
                  )}
                  {!selectMode && duplicateIds.has(card.id) && (
                    <div className="card-dup-badge" title="Esta carta está em múltiplas entradas da coleção">🔁</div>
                  )}
                  {isPreconModifiedDeck && !card.precon_original && (
                    <div
                      className="card-added-badge"
                      title="Carta adicionada (não era do pré-con original) — clique para marcar como original"
                      onClick={(e) => { e.stopPropagation(); setPreconOriginal(card.id, true).then(() => loadCards()); }}
                    >+</div>
                  )}
                  {card.double_faced && card.image_url_back && (
                    <button type="button" className="grid-flip-btn" title="Virar carta"
                      onClick={(e) => toggleFlip(card.id, e)}>
                      ↺
                    </button>
                  )}
                  <div className="card-grid-overlay">
                    <div className="card-grid-name">
                      {card.foil && <span className="foil-text">✦ </span>}
                      {card.proxy && <span className="proxy-indicator" title="Proxy">⚠ </span>}
                      {card.name}
                      {card.double_faced && <span className="dfc-indicator" title="Dupla Face"> ↔</span>}
                    </div>
                    <div className="card-grid-meta">
                      {card.rarity && <span className={`rarity r-${card.rarity.toLowerCase()}`}>{card.rarity}</span>}
                      {card.price_usd > 0 && <span className={`price-tag${isPriceStale(card) ? " price-stale" : ""}`} title={isPriceStale(card) ? (card.price_updated_at ? "Preço desatualizado há mais de 30 dias" : "Preço nunca atualizado via refresh") : undefined}>{isPriceStale(card) && <span className="price-stale-icon">⏰</span>}${card.price_usd.toFixed(2)}{usdToBrl ? <span className="price-brl"> ≈R${(card.price_usd * usdToBrl).toFixed(0)}</span> : null}</span>}
                      {card.storage_id > 0 && storageLocations.length > 0 && (() => {
                        const loc = storageLocations.find(s => s.id === card.storage_id);
                        return loc ? <span className="storage-badge" title={loc.name} style={loc.color ? { '--sb-color': loc.color } : {}}>📦 {loc.name}</span> : null;
                      })()}
                    </div>
                  </div>
                  <div className="card-grid-qty" onClick={(e) => e.stopPropagation()}>
                    <button type="button" className="qty-btn" aria-label="Reduzir quantidade" onClick={() => handleQuantityChange(card.id, -1)} disabled={card.quantity <= 1}>−</button>
                    <span className="qty-display">{card.quantity}</span>
                    <button type="button" className="qty-btn" aria-label="Aumentar quantidade" onClick={() => handleQuantityChange(card.id, +1)}>+</button>
                  </div>
                </div>
              ))}
              {cards.length === 0 && <p className="empty">Nenhuma carta encontrada.</p>}
            </div>
          ) : (
            <div className="list">
              {cards.map((card) => {
                const assignedDeck = card.deck_id > 0 ? decks.find((d) => d.id === card.deck_id) : null;
                return (
                  <div
                    className={`list-item${card.foil ? " is-foil" : ""}${card.full_art ? " is-full-art" : ""}${card.proxy ? " is-proxy" : ""} item-r-${(card.rarity || "x").toLowerCase()}${selectMode && selectedCards.has(card.id) ? " card-selected" : ""}${duplicateIds.has(card.id) ? " card-has-dup" : ""}`}
                    key={card.id}
                    onClick={selectMode ? (e) => handleCardSelect(card.id, cards.indexOf(card), e) : undefined}
                  >
                    {selectMode && (
                      <div className={`card-select-check${selectedCards.has(card.id) ? " checked" : ""}`}>
                        {selectedCards.has(card.id) ? "✓" : ""}
                      </div>
                    )}
                    <div className="list-item-info">
                      <div className="list-item-name">
                        <strong className={card.foil ? "foil-text" : ""}>
                          {card.name}
                        </strong>
                        {card.foil && <span className="foil-text">✦</span>}
                        {card.proxy && <span className="proxy-badge" title="Proxy">⚠ Proxy</span>}
                        {card.full_art && <span className="full-art-badge">◈ Full Art</span>}
                        <CardColorIcons card={card} />
                        {card.rarity && (
                          <span className={`rarity r-${card.rarity.toLowerCase()}`}>
                            {card.rarity}
                          </span>
                        )}
                        {assignedDeck && (
                          <span className="deck-badge" style={getDeckBadgeStyle(assignedDeck.theme_color)}>
                            {assignedDeck.name}
                          </span>
                        )}
                        {duplicateIds.has(card.id) && <span className="card-dup-badge-inline" title="Múltiplas entradas">🔁</span>}
                        {isPreconModifiedDeck && !card.precon_original && (
                          <span
                            className="card-added-badge-inline"
                            title="Adicionada ao deck — clique para marcar como original"
                            onClick={(e) => { e.stopPropagation(); setPreconOriginal(card.id, true).then(() => loadCards()); }}
                          >✚ Adicionada</span>
                        )}
                      </div>
                      <div className="list-item-meta">
                        <span>{card.set_code || "—"} · #{card.collection_number || "—"} · {card.language || "—"} · ×{card.quantity}</span>
                        {card.price_usd > 0 && (
                          <span className={`price-tag${isPriceStale(card) ? " price-stale" : ""}`} title={isPriceStale(card) ? (card.price_updated_at ? "Preço desatualizado há mais de 30 dias" : "Preço nunca atualizado via refresh") : undefined}>
                            {isPriceStale(card) && <span className="price-stale-icon">⏰</span>}${card.price_usd.toFixed(2)}
                          </span>
                        )}
                      </div>
                      <small>{card.type || "—"}{card.subtitle ? ` — ${card.subtitle}` : ""}</small>
                    </div>
                    <div className="actions">
                      <div className="qty-ctrl">
                        <button type="button" className="qty-btn" aria-label="Reduzir quantidade" onClick={() => handleQuantityChange(card.id, -1)} disabled={card.quantity <= 1}>−</button>
                        <span className="qty-display">{card.quantity}</span>
                        <button type="button" className="qty-btn" aria-label="Aumentar quantidade" onClick={() => handleQuantityChange(card.id, +1)}>+</button>
                      </div>
                      <button type="button" onClick={() => handleDetails(card.id)}>Ver</button>
                      <button type="button" className="danger" aria-label="Remover carta" onClick={() => handleDelete(card.id)}>✕</button>
                    </div>
                  </div>
                );
              })}
              {cards.length === 0 && <p className="empty">Nenhuma carta encontrada.</p>}
            </div>
          )}

          {totalPages > 1 && (
            <div className="pagination">
              <button type="button" onClick={() => handlePage(page - 1)} disabled={page <= 1}>‹</button>
              {Array.from({ length: totalPages }, (_, i) => i + 1)
                .filter((p) => p === 1 || p === totalPages || Math.abs(p - page) <= 2)
                .reduce((acc, p, idx, arr) => {
                  if (idx > 0 && p - arr[idx - 1] > 1) acc.push("…");
                  acc.push(p);
                  return acc;
                }, [])
                .map((p, i) =>
                  p === "…"
                    ? <span key={`ellipsis-${i}`} className="pagination-ellipsis">…</span>
                    : <button key={p} type="button" className={p === page ? "active" : ""} onClick={() => handlePage(p)}>{p}</button>
                )}
              <button type="button" onClick={() => handlePage(page + 1)} disabled={page >= totalPages}>›</button>
            </div>
          )}
      </section>
      }

      {/* ── Floating action bar (multi-select) ── */}
      {selectMode && selectedCards.size > 0 && (
        <div className="bulk-action-bar">
          <span className="bulk-count">{selectedCards.size} carta{selectedCards.size !== 1 ? "s" : ""}</span>
          <button type="button" className="bulk-btn bulk-btn-deck" onClick={() => setBulkDeckModal(true)}>🗂 Mover para deck</button>
          <button type="button" className="bulk-btn bulk-btn-export" onClick={handleBulkExport}>📄 Exportar CSV</button>
          <button type="button" className="bulk-btn bulk-btn-delete" onClick={handleBulkDelete}>🗑 Deletar</button>
          <button type="button" className="bulk-btn bulk-btn-cancel" onClick={exitSelectMode}>✕ Cancelar</button>
          {bulkProgress && (
            <span className="bulk-progress">{bulkProgress.done}/{bulkProgress.total}</span>
          )}
        </div>
      )}

      {/* ── Bulk: modal de deck ── */}
      {bulkDeckModal && (
        <div className="modal-overlay" onClick={() => setBulkDeckModal(false)}>
          <div role="dialog" aria-modal="true" className="modal modal-sm" onClick={e => e.stopPropagation()}>
            <h3 className="modal-title">Mover para deck</h3>
            <div className="deck-pick-list">
              <button type="button" className="deck-pick-btn" onClick={() => handleBulkMoveToDeck(0)}>— Sem deck</button>
              {decks.map(d => (
                <button key={d.id} type="button" className="deck-pick-btn" onClick={() => handleBulkMoveToDeck(d.id)}>{d.name}</button>
              ))}
            </div>
            <button type="button" className="modal-close" aria-label="Fechar" onClick={() => setBulkDeckModal(false)}>✕</button>
          </div>
        </div>
      )}

      {/* ── ABA PROXIES ─────────────────────────────────────────────────── */}
      {activeTab === "proxies" && (
        <section className="proxies-screen">
          <div className="proxies-header">
            <h2 className="proxies-title">⚠ Cartas Proxy</h2>
            <p className="proxies-subtitle">
              {proxyLoading ? "Carregando…" : `${proxyCards.length} ${proxyCards.length === 1 ? "carta proxy" : "cartas proxy"} na coleção`}
            </p>
            <button type="button" className="proxies-refresh-btn" onClick={loadProxies} disabled={proxyLoading}>↺ Atualizar</button>
          </div>

          {proxyLoading ? (
            <div className="proxies-loading">
              <div className="eval-spinner">⚙</div>
              <p>Buscando proxies…</p>
            </div>
          ) : proxyCards.length === 0 ? (
            <p className="empty proxies-empty">Nenhuma carta marcada como proxy.</p>
          ) : (
            <div className="list proxies-list">
              {proxyCards.map((card) => {
                const assignedDeck = card.deck_id > 0 ? decks.find((d) => d.id === card.deck_id) : null;
                return (
                  <div
                    key={card.id}
                    className={`list-item is-proxy${card.foil ? " is-foil" : ""} item-r-${(card.rarity || "x").toLowerCase()}`}
                  >
                    <div className="list-item-img-wrap">
                      {card.image_url
                        ? <img src={card.image_url} alt={card.name} className="list-item-thumb" loading="lazy" />
                        : <div className="list-item-thumb-placeholder"><CardColorIcons card={card} /></div>
                      }
                    </div>
                    <div className="list-item-info">
                      <div className="list-item-name">
                        <strong className={card.foil ? "foil-text" : ""}>{card.name}</strong>
                        {card.foil && <span className="foil-text">✦</span>}
                        <span className="proxy-badge">⚠ Proxy</span>
                        <CardColorIcons card={card} />
                        {card.rarity && (
                          <span className={`rarity r-${card.rarity.toLowerCase()}`}>{card.rarity}</span>
                        )}
                        {assignedDeck ? (
                          <span className="deck-badge" style={getDeckBadgeStyle(assignedDeck.theme_color)}>
                            {assignedDeck.name}
                          </span>
                        ) : (
                          <span className="deck-badge deck-badge-none">Sem deck</span>
                        )}
                      </div>
                      <div className="list-item-meta">
                        <span>{card.set_code || "—"} · #{card.collection_number || "—"} · {card.language || "—"} · ×{card.quantity}</span>
                        {card.condition && <span className="condition-tag">{card.condition}</span>}
                      </div>
                      <small>{card.type || "—"}{card.subtitle ? ` — ${card.subtitle}` : ""}</small>
                    </div>
                    <div className="actions">
                      <button type="button" onClick={() => handleDetails(card.id)}>Ver</button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ── MODAL DETALHES ── */}
      {(selectedCard || loadingDetail) && (
        <div className="modal-overlay modal-overlay-card-detail" onClick={() => { setSelectedCard(null); setEditMode(false); setDetailFromDeck(false); }}>
          <div role="dialog" aria-modal="true" className={`modal modal-card-detail rarity-detail-${(selectedCard?.local?.rarity || "c").toLowerCase()} ${cardTypeClass(selectedCard?.local?.type) || ""}`} onClick={(e) => e.stopPropagation()}>
            <div className="modal-rarity-strip" />
            <button className="modal-close" aria-label="Fechar" onClick={() => { setSelectedCard(null); setEditMode(false); setDetailFromDeck(false); }}>✕</button>

            {loadingDetail && <p className="empty">Carregando...</p>}

            {selectedCard && !editMode && (() => {
              const backImg = selectedCard.external?.back_image_url || selectedCard.local?.image_url_back || "";
              const frontImg = selectedCard.external?.image_url || selectedCard.local?.image_url || "";
              const isDFC = !!(selectedCard.local?.double_faced || selectedCard.external?.double_faced || backImg);
              const backName = selectedCard.external?.back_name || "";
              const isFoil = selectedCard.local?.foil;
              return (
              <>
                <div className="modal-top">
                  {(frontImg || backImg) && (
                    <div className={`modal-card-img-wrap${isFoil ? " img-is-foil" : ""}`}>
                      <div className={`dfc-3d-container${isDFC ? " is-dfc-card" : ""}${isDFC && modalFlipped ? " flipped" : ""}`}>
                        <div className="dfc-3d-front">
                          <img src={frontImg} alt={selectedCard.local.name} className="modal-card-img" />
                        </div>
                        {isDFC && backImg && (
                          <div className="dfc-3d-back">
                            <img src={backImg} alt={backName || selectedCard.local.name} className="modal-card-img" />
                          </div>
                        )}
                      </div>
                      {isDFC && backImg && (
                        <button type="button" className="dfc-flip-btn" title="Virar carta"
                          onClick={() => setModalFlipped(f => !f)}>
                          ↺ {modalFlipped ? "Frente" : "Verso"}
                        </button>
                      )}
                    </div>
                  )}
                  {/* ── right column ───────────────────────── */}
                  <div className="modal-card-info">
                    {(() => {
                      const r = (selectedCard.local.rarity || "c").toLowerCase();
                      const rarityLabel = { m: "Mítica", r: "Rara", u: "Incomum", c: "Comum", l: "Terreno", t: "Token" }[r] || r.toUpperCase();
                      return <span className={`modal-rarity-badge rarity-${r}`}>{rarityLabel}</span>;
                    })()}
                    <h2>
                      {isDFC && modalFlipped && backName
                        ? backName
                        : (selectedCard.external?.printed_name || selectedCard.external?.name || selectedCard.local.name)}
                      {selectedCard.local.foil ? " ✦" : ""}
                      {isDFC && <span className="dfc-badge-inline" title="Dupla Face">↔</span>}
                    </h2>
                    {selectedCard.external?.printed_name && !modalFlipped && (
                      <p className="modal-en-name">{selectedCard.external.name}</p>
                    )}

                    <div className="modal-type-mana-row">
                      {(selectedCard.external?.mana_cost || selectedCard.local.mana_cost) && (
                        <span className="modal-mana-cost-text">{selectedCard.external?.mana_cost || selectedCard.local.mana_cost}</span>
                      )}
                      <span className="modal-type-line-text">
                        {selectedCard.external?.printed_type || selectedCard.external?.type || selectedCard.local.type}
                        {selectedCard.local.subtitle ? ` — ${selectedCard.local.subtitle}` : ""}
                      </span>
                    </div>

                    <p className="modal-set-line">
                      {selectedCard.external?.set_name || selectedCard.local.set_code}
                      {selectedCard.local.set_code && selectedCard.external?.set_name ? ` (${selectedCard.local.set_code})` : ""}
                      {selectedCard.local.collection_number ? ` · #${selectedCard.local.collection_number}` : ""}
                      {selectedCard.local.language ? ` · ${selectedCard.local.language.toUpperCase()}` : ""}
                      {selectedCard.local.year ? ` · ${selectedCard.local.year}` : ""}
                    </p>

                    {(selectedCard.external?.printed_text || selectedCard.external?.text || selectedCard.external?.flavor_text) && (
                      <div className="modal-oracle-box">
                        {(selectedCard.external?.printed_text || selectedCard.external?.text) && (
                          <p className="modal-oracle-text">
                            {selectedCard.external.printed_text || selectedCard.external.text}
                          </p>
                        )}
                        {selectedCard.external?.flavor_text && (
                          <>
                            {(selectedCard.external?.printed_text || selectedCard.external?.text) && (
                              <div className="modal-oracle-sep" />
                            )}
                            <p className="modal-oracle-flavor"><em>{selectedCard.external.flavor_text}</em></p>
                          </>
                        )}
                      </div>
                    )}

                    {selectedCard.external?.power && (
                      <div className="modal-pt-badge">
                        {selectedCard.external.power} / {selectedCard.external.toughness}
                      </div>
                    )}
                  </div>
                </div>

                {/* ── compact stats strip ─────────────────── */}
                <div className="modal-stats-strip">
                  <div className="modal-stat-pill">
                    <span>Cor</span>
                    <span className="modal-color-icons">
                      <CardColorIcons card={selectedCard.local} />
                      {!parseCardColorIcons(selectedCard.local).length && (selectedCard.local.color || "—")}
                    </span>
                  </div>
                  {(selectedCard.external?.artist || selectedCard.local.artist) && (
                    <div className="modal-stat-pill"><span>Artista</span>{selectedCard.external?.artist || selectedCard.local.artist}</div>
                  )}
                  {selectedCard.local.condition && (
                    <div className="modal-stat-pill"><span>Condição</span>{selectedCard.local.condition}</div>
                  )}
                  <div className="modal-stat-pill"><span>Qtd.</span>{selectedCard.local.quantity}</div>
                  {selectedCard.local.foil && (
                    <div className="modal-stat-pill modal-stat-foil">✦ Foil</div>
                  )}
                  {selectedCard.local.full_art && (
                    <div className="modal-stat-pill"><span className="full-art-badge">◈ Full Art</span></div>
                  )}
                  {selectedCard.local.deck_id > 0 && (() => {
                    const d = decks.find(dd => dd.id === selectedCard.local.deck_id);
                    return d ? (
                      <div className="modal-stat-pill">
                        <span>Deck</span>
                        <span className="modal-deck-badge" style={getDeckBadgeStyle(d.theme_color)}>{d.name}</span>
                      </div>
                    ) : null;
                  })()}
                  {selectedCard.external?.prices?.usd && (
                    <div className="modal-stat-pill modal-stat-price">
                      <span>Preço</span>
                      <span>
                        ${selectedCard.external.prices.usd}
                        {selectedCard.external.prices.usd_foil ? <small> / foil ${selectedCard.external.prices.usd_foil}</small> : ""}
                        {usdToBrl ? <span className="price-brl"> ≈R${(parseFloat(selectedCard.external.prices.usd) * usdToBrl).toFixed(2)}</span> : null}
                      </span>
                    </div>
                  )}
                  {selectedCard.external?.prices?.eur && (
                    <div className="modal-stat-pill"><span>EUR</span>€{selectedCard.external.prices.eur}{selectedCard.external.prices.eur_foil ? <small> foil €{selectedCard.external.prices.eur_foil}</small> : ""}</div>
                  )}
                </div>

                {priceHistory.length >= 2 && (
                  <div className="modal-price-history">
                    <div className="modal-price-history-header">
                      <span className="modal-price-history-label">Histórico de preço</span>
                      <span className="modal-price-history-count">{priceHistory.length} registros</span>
                    </div>
                    <PriceChart history={priceHistory} width={340} height={120} label={selectedCard?.local?.name} />
                  </div>
                )}

                {selectedCard.local.notes && (
                  <div className="modal-user-notes">
                    <span>Observações</span>
                    {selectedCard.local.notes}
                  </div>
                )}

                {selectedCard.external?.scryfall_uri && (
                  <a className="scryfall-link" href={selectedCard.external.scryfall_uri} target="_blank" rel="noreferrer">
                    Ver no Scryfall ↗
                  </a>
                )}

                <div className="modal-actions">
                  {detailFromDeck ? (
                    <button className="danger" onClick={async () => {
                      await handleUnassignCard(selectedCard.local.id);
                      setSelectedCard(null);
                      setDetailFromDeck(false);
                    }}>Remover do deck</button>
                  ) : (
                    <>
                      <button type="button" className="edit-btn" onClick={handleEditStart}>Editar</button>
                      <button className="danger" onClick={() => handleDelete(selectedCard.local.id)}>Remover carta</button>
                    </>
                  )}
                </div>
              </>
              );
            })()}

            {selectedCard && editMode && (
              <form className="edit-form" onSubmit={(e) => { e.preventDefault(); handleEditSave(); }}>
                <h2>Editar carta</h2>
                <div className="edit-grid">
                  <label className="eg-full">Nome *<input required value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} /></label>
                  <label>Tipo<input value={editForm.type} onChange={(e) => setEditForm({ ...editForm, type: e.target.value })} /></label>
                  <label>Subtítulo<input value={editForm.subtitle} onChange={(e) => setEditForm({ ...editForm, subtitle: e.target.value })} /></label>
                  <label>Nº<input value={editForm.collection_number} onChange={(e) => setEditForm({ ...editForm, collection_number: e.target.value })} /></label>
                  <label>Raridade
                    <select value={editForm.rarity} onChange={(e) => setEditForm({ ...editForm, rarity: e.target.value })}>
                      <option value="">Selecione</option>
                      <option value="L">Land (L)</option>
                      <option value="C">Common (C)</option>
                      <option value="U">Uncommon (U)</option>
                      <option value="R">Rare (R)</option>
                      <option value="M">Mythic (M)</option>
                      <option value="T">Token (T)</option>
                    </select>
                  </label>
                  <label>Sigla<input value={editForm.set_code} onChange={(e) => setEditForm({ ...editForm, set_code: e.target.value })} /></label>
                  <label>Idioma
                    <select value={editForm.language} onChange={(e) => setEditForm({ ...editForm, language: e.target.value })}>
                      <option value="PT">Português</option>
                      <option value="EN">Inglês</option>
                      <option value="ES">Espanhol</option>
                      <option value="JP">Japonês</option>
                      <option value="FR">Francês</option>
                      <option value="DE">Alemão</option>
                    </select>
                  </label>
                  <label>Ano<input type="number" placeholder="Ex: 2016" value={editForm.year || ""} onChange={(e) => setEditForm({ ...editForm, year: e.target.value })} /></label>
                  <label>Artista<input value={editForm.artist} onChange={(e) => setEditForm({ ...editForm, artist: e.target.value })} /></label>
                  <label>Condição
                    <select value={editForm.condition} onChange={(e) => setEditForm({ ...editForm, condition: e.target.value })}>
                      <option value="mint">Mint</option>
                      <option value="near_mint">Near Mint</option>
                      <option value="played">Played</option>
                      <option value="damaged">Damaged</option>
                    </select>
                  </label>
                  <label>Qtd<input type="number" min="1" value={editForm.quantity} onChange={(e) => setEditForm({ ...editForm, quantity: e.target.value })} /></label>
                  <label>Deck
                    <select value={editForm.deck_id} onChange={(e) => setEditForm({ ...editForm, deck_id: Number(e.target.value) })}>
                      <option value={0}>— Nenhum —</option>
                      {decks.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                  </label>
                  <label className="checkbox-label"><input type="checkbox" checked={editForm.foil} onChange={(e) => setEditForm({ ...editForm, foil: e.target.checked })} />Foil</label>
                  <label className="checkbox-label"><input type="checkbox" checked={editForm.full_art || false} onChange={(e) => setEditForm({ ...editForm, full_art: e.target.checked })} />Full Art</label>
                  <label className="checkbox-label"><input type="checkbox" checked={editForm.prerelease} onChange={(e) => setEditForm({ ...editForm, prerelease: e.target.checked })} />Pré-release</label>
                  <label className="checkbox-label proxy-checkbox"><input type="checkbox" checked={editForm.proxy || false} onChange={(e) => setEditForm({ ...editForm, proxy: e.target.checked })} />⚠ Proxy</label>
                  {(() => {
                    const cardDeck = decks.find(d => d.id === (editForm.deck_id || selectedCard?.deck_id));
                    if (!cardDeck || cardDeck.deck_origin !== "precon_modified") return null;
                    return (
                      <label className="checkbox-label precon-original-checkbox">
                        <input type="checkbox"
                          checked={editForm.precon_original !== false}
                          onChange={(e) => setEditForm({ ...editForm, precon_original: e.target.checked })}
                        />📦 Original do pré-con
                      </label>
                    );
                  })()}
                </div>
                <ManaColorPicker value={editForm.color} onChange={(v) => setEditForm({ ...editForm, color: v })} />
                {storageLocations.length > 0 && (
                  <label>Armazenamento
                    <select value={editForm.storage_id ?? 0} onChange={(e) => setEditForm({ ...editForm, storage_id: Number(e.target.value) })}>
                      <option value={0}>— sem local —</option>
                      {storageLocations.map(s => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </select>
                  </label>
                )}
                <label>Observações<textarea value={editForm.notes} onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })} /></label>
                <label className="checkbox-label propagate-label">
                  <input type="checkbox" checked={propagate} onChange={(e) => setPropagate(e.target.checked)} />
                  Aplicar campos compartilhados a todas as cópias idênticas
                </label>
                <div className="modal-actions">
                  <button type="button" onClick={() => setEditMode(false)}>Cancelar</button>
                  <button type="submit" className="save-btn">Salvar</button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
      {/* ── MODAL ARMAZENAMENTO ── */}
      {storageModal && (
        <div className="modal-overlay" onClick={() => { setStorageModal(false); setStorageEditing(null); setStorageForm({ name: "", type: "caixa", color: "", description: "" }); }}>
          <div role="dialog" aria-modal="true" className="modal modal-storage" onClick={(e) => e.stopPropagation()}>
            <button className="modal-close" aria-label="Fechar" onClick={() => { setStorageModal(false); setStorageEditing(null); setStorageForm({ name: "", type: "caixa", color: "", description: "" }); }}>✕</button>
            <h2>📦 Locais de Armazenamento</h2>
            <form className="storage-add-form" onSubmit={(e) => { e.preventDefault(); handleStorageSave(); }}>
              <div className="edit-grid">
                <label>Nome *
                  <input required value={storageForm.name} onChange={(e) => setStorageForm({ ...storageForm, name: e.target.value })} placeholder="Ex: Pasta A, Caixa Commander" />
                </label>
                <label>Tipo
                  <select value={storageForm.type} onChange={(e) => setStorageForm({ ...storageForm, type: e.target.value })}>
                    <option value="caixa">Caixa</option>
                    <option value="pasta">Pasta</option>
                    <option value="sleeve">Sleeve</option>
                    <option value="deckbox">Deckbox</option>
                    <option value="outro">Outro</option>
                  </select>
                </label>
                <label>Cor / Identificação
                  <input value={storageForm.color} onChange={(e) => setStorageForm({ ...storageForm, color: e.target.value })} placeholder="Ex: azul, vermelho, #3a86ff" />
                </label>
                <label>Descrição
                  <input value={storageForm.description} onChange={(e) => setStorageForm({ ...storageForm, description: e.target.value })} placeholder="Opcional" />
                </label>
              </div>
              <div className="modal-actions" style={{ marginTop: 8 }}>
                {storageEditing && <button type="button" onClick={() => { setStorageEditing(null); setStorageForm({ name: "", type: "caixa", color: "", description: "" }); }}>Cancelar edição</button>}
                <button type="submit" className="save-btn">{storageEditing ? "Salvar alteração" : "+ Adicionar"}</button>
              </div>
            </form>
            <div className="storage-list">
              {storageLocations.length === 0 && <p className="empty">Nenhum local cadastrado.</p>}
              {storageLocations.map(loc => (
                <div key={loc.id} className="storage-list-item">
                  <span className="storage-type-icon">{loc.type === "pasta" ? "📁" : loc.type === "sleeve" ? "🃏" : loc.type === "deckbox" ? "📦" : "📦"}</span>
                  <div className="storage-list-info">
                    <strong>{loc.name}</strong>
                    {loc.color && <span className="storage-color-tag" style={{ background: loc.color.startsWith("#") ? loc.color : undefined }}>{loc.color}</span>}
                    <span className="storage-card-count">{loc.card_count} carta{loc.card_count !== 1 ? "s" : ""}</span>
                    {loc.description && <span className="storage-desc">{loc.description}</span>}
                  </div>
                  <div className="storage-actions">
                    <button type="button" onClick={() => handleStorageEdit(loc)}>✎</button>
                    <button type="button" className="danger" onClick={() => handleStorageDelete(loc.id)}>✕</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── FAB MOBILE ── */}
      {activeTab === "collection" && (
        <button type="button" className="mobile-fab" onClick={() => setQuickAddModal(true)} aria-label="Adicionar carta" title="Busca Rápida">+</button>
      )}
      {activeTab === "tokens" && (
        <button type="button" className="mobile-fab mobile-fab-token" onClick={() => { setTokenAddModal(true); setTokenPreviewFront(null); setTokenPreviewBack(null); setTokenForm(EMPTY_TOKEN_FORM); setTokenSearchError(""); }} aria-label="Adicionar token" title="Adicionar Token">+</button>
      )}
      </main>
    </>
  );
}
