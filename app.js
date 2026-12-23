const LEGACY_STORAGE_KEY = "controle_entregas_lucro_v4";
const STORAGE_KEY = "controle_turno_separado_v5";

const COMPANIES = ["Liga da Pizza", "Pátio da Mansa"];
const DEFAULT_FEES = {
  "Liga da Pizza": [7, 8, 10, 12, 15],
  "Pátio da Mansa": [5, 6, 7, 8, 10, 12, 15]
};
const DAILY_RATE_OPTIONS = {
  "Liga da Pizza": [20, 40],
  "Pátio da Mansa": [30]
};

let isOnline = navigator.onLine;
let currentCompany = COMPANIES[0];
let currentTab = "today";

function createEmptyDay() {
  return { deliveries: [], expenses: [], dailyRate: 0 };
}

function createDefaultState() {
  return {
    todayByCompany: {
      "Liga da Pizza": createEmptyDay(),
      "Pátio da Mansa": createEmptyDay()
    },
    historyByCompany: {
      "Liga da Pizza": [],
      "Pátio da Mansa": []
    },
    feesByCompany: {
      "Liga da Pizza": [...DEFAULT_FEES["Liga da Pizza"]],
      "Pátio da Mansa": [...DEFAULT_FEES["Pátio da Mansa"]]
    }
  };
}

let state = createDefaultState();

function sanitizeDailyRate(companyName, value) {
  const val = Number(value) || 0;
  if (val === 0) return 0;
  const allowed = DAILY_RATE_OPTIONS[companyName] || [20, 40];
  return allowed.includes(val) ? val : 0;
}

function sanitizeAllDailyRates(targetState = state) {
  COMPANIES.forEach(company => {
    const day = targetState.todayByCompany?.[company];
    if (day) {
      day.dailyRate = sanitizeDailyRate(company, day.dailyRate);
    }
  });
}

function migrateFromLegacyIfNeeded(s) {
  try {
    const rawLegacy = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!rawLegacy) return s;

    const legacy = JSON.parse(rawLegacy);
    const ligaToday = s.todayByCompany["Liga da Pizza"];
    const ligaHist = s.historyByCompany["Liga da Pizza"];

    const hasNewData =
      ligaToday.deliveries.length > 0 ||
      ligaToday.expenses.length > 0 ||
      ligaToday.dailyRate > 0 ||
      ligaHist.length > 0;

    if (!hasNewData && legacy) {
      s.todayByCompany["Liga da Pizza"] = {
        deliveries: Array.isArray(legacy.deliveries) ? legacy.deliveries : [],
        expenses: Array.isArray(legacy.expenses) ? legacy.expenses : [],
        dailyRate: sanitizeDailyRate("Liga da Pizza", legacy.dailyRate)
      };
      s.historyByCompany["Liga da Pizza"] = Array.isArray(legacy.historyDays)
        ? legacy.historyDays
        : [];
    }
  } catch (e) {}
  return s;
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {}
}

function loadState() {
  let loaded = createDefaultState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      loaded = {
        todayByCompany: {
          "Liga da Pizza": parsed.todayByCompany?.["Liga da Pizza"] || createEmptyDay(),
          "Pátio da Mansa": parsed.todayByCompany?.["Pátio da Mansa"] || createEmptyDay()
        },
        historyByCompany: {
          "Liga da Pizza": Array.isArray(parsed.historyByCompany?.["Liga da Pizza"]) ? parsed.historyByCompany["Liga da Pizza"] : [],
          "Pátio da Mansa": Array.isArray(parsed.historyByCompany?.["Pátio da Mansa"]) ? parsed.historyByCompany["Pátio da Mansa"] : []
        },
        feesByCompany: {
          "Liga da Pizza": Array.isArray(parsed.feesByCompany?.["Liga da Pizza"]) ? parsed.feesByCompany["Liga da Pizza"] : [...DEFAULT_FEES["Liga da Pizza"]],
          "Pátio da Mansa": Array.isArray(parsed.feesByCompany?.["Pátio da Mansa"]) ? parsed.feesByCompany["Pátio da Mansa"] : [...DEFAULT_FEES["Pátio da Mansa"]]
        }
      };
    }
  } catch (e) {}

  state = migrateFromLegacyIfNeeded(loaded);
  sanitizeAllDailyRates(state);
  saveState();
}

function todayData() {
  return state.todayByCompany[currentCompany];
}

function historyData() {
  return state.historyByCompany[currentCompany];
}

function feesData() {
  return state.feesByCompany[currentCompany] || DEFAULT_FEES[currentCompany];
}

function formatBRL(val) {
  const num = Number(val || 0);
  const sign = num < 0 ? "- " : "";
  return sign + "R$ " + Math.abs(num).toFixed(2).replace(".", ",");
}

function parseBRLInput(str) {
  if (!str) return 0;
  const cleaned = String(str).replace(/[^\d,.-]/g, "").replace(",", ".");
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

function getTotals(delivArr = todayData().deliveries, expArr = todayData().expenses, diariaVal = todayData().dailyRate) {
  const count = delivArr.length;
  const feesTotal = delivArr.reduce((acc, item) => acc + (Number(item.fee) || 0), 0);
  const diaria = sanitizeDailyRate(currentCompany, diariaVal);
  const gross = feesTotal + diaria;
  const totalExpenses = expArr.reduce((acc, item) => acc + (Number(item.amount) || 0), 0);
  const profit = gross - totalExpenses;
  const avg = count > 0 ? feesTotal / count : 0;
  return { count, feesTotal, diaria, gross, totalExpenses, profit, avg };
}

function setCompany(companyName) {
  if (!COMPANIES.includes(companyName)) return;
  currentCompany = companyName;
  document.querySelectorAll(".company-btn").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.company === companyName);
  });
  renderAll();
  if (currentTab === "history") renderHistory();
}

function switchTab(tabName) {
  currentTab = tabName;
  const todayBtn = document.getElementById("tabTodayBtn");
  const histBtn = document.getElementById("tabHistoryBtn");
  const todayView = document.getElementById("todayView");
  const histView = document.getElementById("historyView");

  if (tabName === "history") {
    todayBtn.classList.remove("active");
    histBtn.classList.add("active");
    todayView.classList.add("hidden");
    histView.classList.remove("hidden");
    renderHistory();
  } else {
    histBtn.classList.remove("active");
    todayBtn.classList.add("active");
    histView.classList.add("hidden");
    todayView.classList.remove("hidden");
    renderAll();
  }
}

function renderDiariaGrid() {
  const grid = document.getElementById("diariaGrid");
  if (!grid) return;

  const currentRate = sanitizeDailyRate(currentCompany, todayData().dailyRate);
  const options = DAILY_RATE_OPTIONS[currentCompany] || [20, 40];

  grid.style.gridTemplateColumns = options.length === 1 ? "1fr" : "repeat(2, 1fr)";
  grid.innerHTML = options.map(val => {
    const activeClass = currentRate === val ? " active" : "";
    return `
      <button type="button" onclick="toggleDiaria(${val})" class="diaria-btn${activeClass}">
        <span class="diaria-kicker">DIÁRIA</span>
        <strong>${formatBRL(val)}</strong>
      </button>
    `;
  }).join("");
}

function toggleDiaria(value) {
  const val = sanitizeDailyRate(currentCompany, value);
  if (val === 0) return;

  const t = todayData();
  const currentRate = sanitizeDailyRate(currentCompany, t.dailyRate);

  if (currentRate === val) {
    t.dailyRate = 0;
    showToast("Diária removida do dia.");
  } else {
    t.dailyRate = val;
    triggerBeep();
    showToast(`Diária de ${formatBRL(val)} ativada!`);
  }
  saveState();
  renderAll();
}

function setDiaria(value) {
  todayData().dailyRate = sanitizeDailyRate(currentCompany, value);
  saveState();
  renderAll();
  showToast("Diária zerada.");
}

function renderFeesGrid() {
  const grid = document.getElementById("presetsGrid");
  if (!grid) return;
  const fees = feesData();
  grid.innerHTML =
    fees.map(fee => `
      <button type="button" onclick="addDelivery(${fee})" class="preset-btn">
        <span class="preset-plus">+1</span>
        <strong>${formatBRL(fee)}</strong>
      </button>
    `).join("") +
    `<button type="button" onclick="openCustomFeeModal()" class="preset-btn preset-btn-other">
      <span class="preset-plus">✎</span>
      <strong>Outro</strong>
    </button>`;
}

function editCompanyFees() {
  const current = feesData().join(", ");
  const raw = prompt(`Digite as taxas de ${currentCompany} separadas por vírgula:`, current);
  if (!raw) return;
  const parsed = raw
    .split(",")
    .map(v => parseBRLInput(v))
    .filter(n => n > 0);
  if (!parsed.length) {
    showToast("Informe valores válidos.");
    return;
  }
  state.feesByCompany[currentCompany] = parsed;
  saveState();
  renderFeesGrid();
  showToast("Taxas atualizadas!");
}

function renderAll() {
  const t = todayData();
  const activeRate = sanitizeDailyRate(currentCompany, t.dailyRate);
  if (activeRate !== t.dailyRate) {
    t.dailyRate = activeRate;
    saveState();
  }

  const { count, feesTotal, diaria, gross, totalExpenses, profit } = getTotals();

  document.getElementById("headerCompanySubtitle").innerText = currentCompany;
  document.getElementById("presetsCompanyLabel").innerText = `Taxas — ${currentCompany}`;
  document.getElementById("deliveriesTitle").innerText = `Entregas de Hoje — ${currentCompany}`;

  document.getElementById("totalCountDisplay").innerText = String(count);
  document.getElementById("totalGrossDisplay").innerText = formatBRL(gross);
  document.getElementById("grossBreakdownText").innerText = `Taxas: ${formatBRL(feesTotal)} • Diária: ${formatBRL(diaria)}`;
  document.getElementById("totalExpensesDisplay").innerText = formatBRL(totalExpenses);

  const profitEl = document.getElementById("netProfitDisplay");
  profitEl.innerText = formatBRL(profit);
  profitEl.className = profit < 0 ? "profit-value text-red-light" : "profit-value text-green";

  const statusEl = document.getElementById("diariaStatusText");
  const clearBtn = document.getElementById("clearDiariaBtn");
  renderDiariaGrid();

  if (activeRate > 0) {
    statusEl.innerText = `${formatBRL(activeRate)} ativa`;
    statusEl.className = "diaria-status active";
    clearBtn.classList.remove("hidden");
  } else {
    statusEl.innerText = "Nenhuma selecionada";
    statusEl.className = "diaria-status";
    clearBtn.classList.add("hidden");
  }

  renderFeesGrid();

  const expSection = document.getElementById("expensesSection");
  const expList = document.getElementById("expensesList");
  if (t.expenses.length === 0) {
    expSection.classList.add("hidden");
    expList.innerHTML = "";
  } else {
    expSection.classList.remove("hidden");
    expList.innerHTML = t.expenses.map(item => `
      <article class="delivery-row-card">
        <div class="row-left">
          <div class="row-top-line">
            <span class="expense-pill">GASTO</span>
            <span class="time-text">${item.time} • ${item.desc || "Despesa"}</span>
          </div>
        </div>
        <div class="row-right">
          <strong class="row-expense">- ${formatBRL(item.amount)}</strong>
          <button type="button" onclick="deleteExpense('${item.uid}')" class="mini-btn mini-btn-del">✕</button>
        </div>
      </article>
    `).join("");
  }

  const listEl = document.getElementById("deliveriesList");
  if (t.deliveries.length === 0) {
    listEl.innerHTML = `
      <div class="empty-state">
        <strong>Nenhuma entrega registrada hoje em ${currentCompany}</strong>
        <p style="margin-top:6px;">Toque no valor da taxa acima sempre que finalizar uma entrega.</p>
      </div>
    `;
    return;
  }

  listEl.innerHTML = t.deliveries.map((item, idx) => {
    const numSeq = t.deliveries.length - idx;
    return `
      <article class="delivery-row-card">
        <div class="row-left">
          <div class="row-top-line">
            <span class="seq-pill">Entrega #${numSeq}</span>
            <span class="time-text">às ${item.time}</span>
          </div>
        </div>
        <div class="row-right">
          <strong class="row-fee">+ ${formatBRL(item.fee)}</strong>
          <button type="button" onclick="deleteDelivery('${item.uid}')" class="mini-btn mini-btn-del">✕</button>
        </div>
      </article>
    `;
  }).join("");
}

function renderHistory() {
  const days = historyData();
  const totalDays = days.length;
  const totalDeliv = days.reduce((acc, d) => acc + (Number(d.count) || 0), 0);
  const totalProfit = days.reduce((acc, d) => acc + (Number(d.profit) || 0), 0);

  document.getElementById("histKickerLabel").innerText = `ACUMULADO — ${currentCompany.toUpperCase()}`;
  document.getElementById("historyTitle").innerText = `Dias Anteriores — ${currentCompany}`;
  document.getElementById("histDaysCount").innerText = String(totalDays);
  document.getElementById("histDeliveriesCount").innerText = String(totalDeliv);

  const histProfitEl = document.getElementById("histTotalProfit");
  histProfitEl.innerText = formatBRL(totalProfit);
  histProfitEl.className = totalProfit < 0 ? "text-red-light" : "text-green";

  const listEl = document.getElementById("historyList");
  if (days.length === 0) {
    listEl.innerHTML = `
      <div class="empty-state">
        <strong>Nenhum dia salvo em ${currentCompany} ainda</strong>
        <p style="margin-top:6px;">Ao encerrar um turno, clique em <strong>Salvar e Zerar Dia</strong>.</p>
      </div>
    `;
    return;
  }

  listEl.innerHTML = days.map(day => {
    const profitColor = Number(day.profit) < 0 ? "text-red" : "row-fee";
    const diariaVal = Number(day.diaria) || 0;
    const diariaBadge = diariaVal > 0 ? `<span class="diaria-pill">Diária ${formatBRL(diariaVal)}</span>` : "";
    const feesVal = day.feesTotal !== undefined ? day.feesTotal : day.gross;

    return `
      <article class="history-day-card" onclick="openHistoryDetail('${day.id}')">
        <div class="history-day-top">
          <div>
            <div>
              <strong class="history-date">${day.dateLabel}</strong>
              ${diariaBadge}
            </div>
            <span class="history-meta">${day.count} ${day.count === 1 ? "entrega" : "entregas"} • Taxas: ${formatBRL(feesVal)}</span>
          </div>
          <div class="history-right">
            <strong class="${profitColor}">${formatBRL(day.profit)}</strong>
            <small>lucro</small>
          </div>
        </div>
        <div class="history-day-foot">
          <span>Bruto: ${formatBRL(day.gross)} • Gastos: ${formatBRL(day.totalExpenses)}</span>
          <button type="button" onclick="event.stopPropagation(); deleteHistoryDay('${day.id}')" class="mini-btn mini-btn-del">✕</button>
        </div>
      </article>
    `;
  }).join("");
}

function openHistoryDetail(dayId) {
  const day = historyData().find(d => d.id === dayId);
  if (!day) return;

  const diariaVal = Number(day.diaria) || 0;
  const feesVal = day.feesTotal !== undefined ? day.feesTotal : day.gross;

  document.getElementById("histDetailTitle").innerText = `${day.dateLabel} — ${currentCompany}`;
  document.getElementById("histDetailSubtitle").innerText = `Encerrado às ${day.closedAt || "--:--"}`;

  const deliveriesHtml = (day.deliveries && day.deliveries.length > 0)
    ? day.deliveries.slice().reverse().map((item, idx) => `
        <div class="detail-item-row">
          <span>Entrega #${idx + 1} (${item.time})</span>
          <strong class="row-fee">+ ${formatBRL(item.fee)}</strong>
        </div>
      `).join("")
    : `<p class="detail-empty">Sem detalhes individuais de entregas.</p>`;

  const expensesHtml = (day.expenses && day.expenses.length > 0)
    ? day.expenses.map(exp => `
        <div class="detail-item-row">
          <span>${exp.desc || "Gasto"} (${exp.time})</span>
          <strong class="text-red">- ${formatBRL(exp.amount)}</strong>
        </div>
      `).join("")
    : `<p class="detail-empty">Nenhum gasto lançado nesse dia.</p>`;

  document.getElementById("histDetailBody").innerHTML = `
    <div class="closing-row"><span>Entregas feitas</span><strong>${day.count}</strong></div>
    <div class="closing-row"><span>Total em taxas</span><strong class="text-blue-dark">${formatBRL(feesVal)}</strong></div>
    <div class="closing-row"><span>(+) Diária do dia</span><strong class="text-blue-dark">${formatBRL(diariaVal)}</strong></div>
    <div class="closing-row"><span>(-) Gastos do dia</span><strong class="text-red">${formatBRL(day.totalExpenses)}</strong></div>
    <div class="closing-total-box"><span>LUCRO LÍQUIDO</span><strong>${formatBRL(day.profit)}</strong></div>
    <div class="detail-block"><h4>Entregas</h4>${deliveriesHtml}</div>
    <div class="detail-block"><h4>Gastos</h4>${expensesHtml}</div>
  `;

  document.getElementById("historyDetailModal").classList.remove("hidden");
}

function closeHistoryDetail() {
  document.getElementById("historyDetailModal").classList.add("hidden");
}

function deleteHistoryDay(dayId) {
  const days = historyData();
  const idx = days.findIndex(d => d.id === dayId);
  if (idx === -1) return;
  if (!confirm(`Remover este dia do histórico de ${currentCompany}?`)) return;
  days.splice(idx, 1);
  saveState();
  renderHistory();
  showToast("Dia removido.");
}

function clearAllHistory() {
  if (historyData().length === 0) {
    showToast("O histórico já está vazio.");
    return;
  }
  if (!confirm(`Apagar todo o histórico de ${currentCompany}?`)) return;
  state.historyByCompany[currentCompany] = [];
  saveState();
  renderHistory();
  showToast("Histórico apagado.");
}

function openAddOldDayModal() {
  document.getElementById("oldDayForm").reset();
  document.getElementById("oldDaySubtitle").innerText = `Salvar no histórico de ${currentCompany}`;
  document.getElementById("oldDayModal").classList.remove("hidden");
}

function closeAddOldDayModal() {
  document.getElementById("oldDayModal").classList.add("hidden");
}

function submitOldDay(event) {
  event.preventDefault();
  const dateLabel = document.getElementById("oldDayDate").value.trim();
  const count = Number(document.getElementById("oldDayCount").value) || 0;
  const feesTotal = parseBRLInput(document.getElementById("oldDayFees").value);
  const diaria = parseBRLInput(document.getElementById("oldDayDiaria").value);
  const totalExpenses = parseBRLInput(document.getElementById("oldDayExpenses").value);
  const gross = feesTotal + diaria;
  const profit = gross - totalExpenses;
  const avg = count > 0 ? feesTotal / count : 0;

  historyData().unshift({
    id: String(Date.now()),
    dateLabel,
    closedAt: "Manual",
    count,
    feesTotal,
    diaria,
    gross,
    totalExpenses,
    profit,
    avg,
    deliveries: [],
    expenses: []
  });

  saveState();
  closeAddOldDayModal();
  renderHistory();
  showToast("Dia adicionado ao histórico!");
}

function exportBackup() {
  const json = JSON.stringify(state, null, 2);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(json)
      .then(() => showToast("Backup JSON copiado!"))
      .catch(() => prompt("Copie seu backup JSON:", json));
  } else {
    prompt("Copie seu backup JSON:", json);
  }
}

function normalizeJsonText(raw) {
  return String(raw || "")
    .replace(/^\uFEFF/, "")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .trim();
}

function importBackup() {
  const modal = document.getElementById("importBackupModal");
  const textarea = document.getElementById("backupJsonTextarea");
  const fileInput = document.getElementById("backupFileInput");
  if (!modal || !textarea) return;

  textarea.value = "";
  if (fileInput) fileInput.value = "";
  modal.classList.remove("hidden");
  setTimeout(() => textarea.focus(), 80);
}

function closeImportBackupModal() {
  const modal = document.getElementById("importBackupModal");
  if (modal) modal.classList.add("hidden");
}

function handleBackupFile(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = () => {
    const textarea = document.getElementById("backupJsonTextarea");
    if (textarea) textarea.value = String(reader.result || "");
  };
  reader.readAsText(file, "utf-8");
}

function applyImportedBackupText(raw) {
  const cleaned = normalizeJsonText(raw);
  if (!cleaned) {
    showToast("Cole o JSON ou selecione um arquivo.");
    return;
  }

  try {
    const parsed = JSON.parse(cleaned);
    if (!parsed.todayByCompany || !parsed.historyByCompany) {
      throw new Error("Formato inválido");
    }

    const base = createDefaultState();
    state = {
      todayByCompany: {
        "Liga da Pizza": parsed.todayByCompany["Liga da Pizza"] || createEmptyDay(),
        "Pátio da Mansa": parsed.todayByCompany["Pátio da Mansa"] || createEmptyDay()
      },
      historyByCompany: {
        "Liga da Pizza": Array.isArray(parsed.historyByCompany["Liga da Pizza"]) ? parsed.historyByCompany["Liga da Pizza"] : [],
        "Pátio da Mansa": Array.isArray(parsed.historyByCompany["Pátio da Mansa"]) ? parsed.historyByCompany["Pátio da Mansa"] : []
      },
      feesByCompany: {
        "Liga da Pizza": Array.isArray(parsed.feesByCompany?.["Liga da Pizza"]) ? parsed.feesByCompany["Liga da Pizza"] : [...base.feesByCompany["Liga da Pizza"]],
        "Pátio da Mansa": Array.isArray(parsed.feesByCompany?.["Pátio da Mansa"]) ? parsed.feesByCompany["Pátio da Mansa"] : [...base.feesByCompany["Pátio da Mansa"]]
      }
    };

    sanitizeAllDailyRates(state);
    saveState();
    closeImportBackupModal();
    renderAll();
    if (currentTab === "history") renderHistory();
    showToast("Backup importado com sucesso!");
  } catch (e) {
    showToast("JSON inválido. Verifique se copiou tudo.");
  }
}

function submitImportBackup() {
  const textarea = document.getElementById("backupJsonTextarea");
  applyImportedBackupText(textarea ? textarea.value : "");
}

function addDelivery(feeValue) {
  const fee = Number(feeValue) || 0;
  if (fee <= 0) return;

  const now = new Date();
  const timeStr = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

  todayData().deliveries.unshift({
    uid: String(Date.now()) + "_" + Math.random().toString(36).slice(2, 6),
    time: timeStr,
    fee
  });

  triggerBeep();
  saveState();
  renderAll();
  showToast(`+1 entrega (${formatBRL(fee)})`);
}

function openCustomFeeModal() {
  document.getElementById("customFeeForm").reset();
  document.getElementById("customFeeSubtitle").innerText = `Registrar em ${currentCompany}`;
  document.getElementById("customFeeModal").classList.remove("hidden");
  setTimeout(() => document.getElementById("customFeeInput").focus(), 80);
}

function closeCustomFeeModal() {
  document.getElementById("customFeeModal").classList.add("hidden");
}

function submitCustomFee(event) {
  event.preventDefault();
  const fee = parseBRLInput(document.getElementById("customFeeInput").value);
  if (fee <= 0) {
    showToast("Informe um valor maior que zero.");
    return;
  }
  closeCustomFeeModal();
  addDelivery(fee);
}

function deleteDelivery(uid) {
  const arr = todayData().deliveries;
  const idx = arr.findIndex(d => d.uid === uid);
  if (idx === -1) return;
  if (!confirm("Remover esta entrega da contagem?")) return;
  arr.splice(idx, 1);
  saveState();
  renderAll();
  showToast("Entrega removida.");
}

function openExpenseModal() {
  document.getElementById("expenseForm").reset();
  document.getElementById("expenseModal").classList.remove("hidden");
  setTimeout(() => document.getElementById("expenseAmountInput").focus(), 80);
}

function closeExpenseModal() {
  document.getElementById("expenseModal").classList.add("hidden");
}

function setExpenseDesc(text) {
  document.getElementById("expenseDescInput").value = text;
}

function submitExpense(event) {
  event.preventDefault();
  const amount = parseBRLInput(document.getElementById("expenseAmountInput").value);
  const desc = document.getElementById("expenseDescInput").value.trim() || "Gasolina / Gasto";

  if (amount <= 0) {
    showToast("Informe o valor do gasto.");
    return;
  }

  const now = new Date();
  const timeStr = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

  todayData().expenses.unshift({
    uid: String(Date.now()) + "_" + Math.random().toString(36).slice(2, 6),
    time: timeStr,
    amount,
    desc
  });

  saveState();
  renderAll();
  closeExpenseModal();
  showToast(`Gasto descontado (- ${formatBRL(amount)})`);
}

function deleteExpense(uid) {
  const arr = todayData().expenses;
  const idx = arr.findIndex(e => e.uid === uid);
  if (idx === -1) return;
  if (!confirm("Remover este gasto?")) return;
  arr.splice(idx, 1);
  saveState();
  renderAll();
  showToast("Gasto removido.");
}

function openClosingModal() {
  const { count, feesTotal, diaria, gross, totalExpenses, profit, avg } = getTotals();
  const dateStr = new Date().toLocaleDateString("pt-BR");

  document.getElementById("closingDateText").innerText = `${currentCompany} • ${dateStr}`;
  document.getElementById("closeCountVal").innerText = `${count} ${count === 1 ? "entrega" : "entregas"}`;
  document.getElementById("closeFeesVal").innerText = formatBRL(feesTotal);
  document.getElementById("closeDiariaVal").innerText = formatBRL(diaria);
  document.getElementById("closeGrossVal").innerText = formatBRL(gross);
  document.getElementById("closeAvgVal").innerText = formatBRL(avg);
  document.getElementById("closeExpVal").innerText = formatBRL(totalExpenses);
  document.getElementById("closeProfitVal").innerText = formatBRL(profit);

  document.getElementById("closingModal").classList.remove("hidden");
}

function closeClosingModal() {
  document.getElementById("closingModal").classList.add("hidden");
}

function copyClosingSummary() {
  const { count, feesTotal, diaria, gross, totalExpenses, profit, avg } = getTotals();
  const dateStr = new Date().toLocaleDateString("pt-BR");

  const text = [
    `📊 *Fechamento — ${currentCompany} (${dateStr})*`,
    `• Entregas feitas: ${count}`,
    `• Total em taxas: ${formatBRL(feesTotal)}`,
    `• Diária do dia: ${formatBRL(diaria)}`,
    `• Total bruto: ${formatBRL(gross)}`,
    `• Média por entrega: ${formatBRL(avg)}`,
    `• Gastos do dia: ${formatBRL(totalExpenses)}`,
    `• *Lucro líquido: ${formatBRL(profit)}*`
  ].join("\n");

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text)
      .then(() => showToast("Resumo copiado!"))
      .catch(() => showToast("Não foi possível copiar."));
  } else {
    showToast("Resumo pronto para compartilhar.");
  }
}

function archiveAndResetDay() {
  const t = todayData();
  if (t.deliveries.length === 0 && t.expenses.length === 0 && t.dailyRate === 0) {
    showToast("Não há registros hoje para salvar.");
    return;
  }
  if (!confirm(`Salvar o resumo de hoje em ${currentCompany} e zerar o dia atual?`)) return;

  const { count, feesTotal, diaria, gross, totalExpenses, profit, avg } = getTotals();
  const now = new Date();
  const dateLabel = now.toLocaleDateString("pt-BR");
  const closedAt = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

  historyData().unshift({
    id: String(Date.now()),
    dateLabel,
    closedAt,
    count,
    feesTotal,
    diaria,
    gross,
    totalExpenses,
    profit,
    avg,
    deliveries: t.deliveries.slice(),
    expenses: t.expenses.slice()
  });

  state.todayByCompany[currentCompany] = createEmptyDay();
  saveState();
  renderAll();
  showToast(`Dia salvo em ${currentCompany}!`);
}

function resetDayDataWithoutSaving() {
  const t = todayData();
  if (t.deliveries.length === 0 && t.expenses.length === 0 && t.dailyRate === 0) {
    showToast("O dia já está zerado.");
    return;
  }
  if (!confirm(`Zerar entregas, diária e gastos de hoje em ${currentCompany} sem salvar?`)) return;
  state.todayByCompany[currentCompany] = createEmptyDay();
  saveState();
  renderAll();
  showToast("Dia zerado.");
}

function applyNetworkUI() {
  const btn = document.getElementById("networkToggle");
  const text = document.getElementById("networkText");
  const banner = document.getElementById("offlineBanner");

  if (isOnline) {
    btn.className = "status-pill online";
    text.innerText = "Online";
    banner.classList.add("hidden");
  } else {
    btn.className = "status-pill offline";
    text.innerText = "Offline";
    banner.classList.remove("hidden");
  }
}

function toggleNetwork() {
  isOnline = !isOnline;
  applyNetworkUI();
}

function triggerBeep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(1046.5, ctx.currentTime);
    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.14);
  } catch (e) {}
}

function showToast(msg) {
  const toast = document.getElementById("toast");
  document.getElementById("toastMsg").innerText = msg;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 2300);
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  });
}

window.addEventListener("online", () => {
  isOnline = true;
  applyNetworkUI();
});

window.addEventListener("offline", () => {
  isOnline = false;
  applyNetworkUI();
});

loadState();
applyNetworkUI();
renderAll();
