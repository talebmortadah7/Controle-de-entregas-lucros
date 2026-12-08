const STORAGE_KEY = "controle_entregas_lucro_v4";

let isOnline = navigator.onLine;
let deliveries = [];
let expenses = [];
let dailyRate = 0; // Diária do dia: 0, 20 ou 40
let historyDays = [];
let currentTab = "today";
let deferredInstallPrompt = null;

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ deliveries, expenses, dailyRate, historyDays }));
  } catch (e) {}
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    deliveries = Array.isArray(data.deliveries) ? data.deliveries : [];
    expenses = Array.isArray(data.expenses) ? data.expenses : [];
    dailyRate = Number(data.dailyRate) || 0;
    historyDays = Array.isArray(data.historyDays) ? data.historyDays : [];
  } catch (e) {
    deliveries = [];
    expenses = [];
    dailyRate = 0;
    historyDays = [];
  }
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

function getTotals(delivArr = deliveries, expArr = expenses, diariaVal = dailyRate) {
  const count = delivArr.length;
  const feesTotal = delivArr.reduce((acc, item) => acc + (Number(item.fee) || 0), 0);
  const diaria = Number(diariaVal) || 0;
  const gross = feesTotal + diaria;
  const totalExpenses = expArr.reduce((acc, item) => acc + (Number(item.amount) || 0), 0);
  const profit = gross - totalExpenses;
  const avg = count > 0 ? feesTotal / count : 0;
  return { count, feesTotal, diaria, gross, totalExpenses, profit, avg };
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

// ==========================================================
// DIÁRIA DO DIA (R$ 20 OU R$ 40)
// ==========================================================
function toggleDiaria(value) {
  const val = Number(value) || 0;
  if (dailyRate === val) {
    dailyRate = 0;
    showToast("Diária removida do dia.");
  } else {
    dailyRate = val;
    triggerBeep();
    showToast(`Diária de ${formatBRL(val)} ativada!`);
  }
  saveState();
  renderAll();
}

function setDiaria(value) {
  dailyRate = Number(value) || 0;
  saveState();
  renderAll();
  showToast("Diária zerada.");
}

// ==========================================================
// RENDERIZAÇÃO PRINCIPAL (HOJE)
// ==========================================================
function renderAll() {
  const { count, feesTotal, diaria, gross, totalExpenses, profit } = getTotals();

  document.getElementById("totalCountDisplay").innerText = String(count);
  document.getElementById("totalGrossDisplay").innerText = formatBRL(gross);
  document.getElementById("grossBreakdownText").innerText = `Taxas: ${formatBRL(feesTotal)} • Diária: ${formatBRL(diaria)}`;
  document.getElementById("totalExpensesDisplay").innerText = formatBRL(totalExpenses);

  const profitEl = document.getElementById("netProfitDisplay");
  profitEl.innerText = formatBRL(profit);
  profitEl.className = profit < 0 ? "profit-value text-red-light" : "profit-value text-green";

  const statusEl = document.getElementById("diariaStatusText");
  const clearBtn = document.getElementById("clearDiariaBtn");
  const btn20 = document.getElementById("btnDiaria20");
  const btn40 = document.getElementById("btnDiaria40");

  btn20.classList.toggle("active", dailyRate === 20);
  btn40.classList.toggle("active", dailyRate === 40);

  if (dailyRate > 0) {
    statusEl.innerText = `${formatBRL(dailyRate)} ativa`;
    statusEl.className = "diaria-status active";
    clearBtn.classList.remove("hidden");
  } else {
    statusEl.innerText = "Nenhuma selecionada";
    statusEl.className = "diaria-status";
    clearBtn.classList.add("hidden");
  }

  const expSection = document.getElementById("expensesSection");
  const expList = document.getElementById("expensesList");

  if (expenses.length === 0) {
    expSection.classList.add("hidden");
    expList.innerHTML = "";
  } else {
    expSection.classList.remove("hidden");
    expList.innerHTML = expenses.map(item => `
      <article class="delivery-row-card expense-row-card">
        <div class="row-left">
          <div class="row-top-line">
            <span class="expense-pill">GASTO</span>
            <span class="time-text">${item.time} • ${item.desc || "Despesa"}</span>
          </div>
        </div>
        <div class="row-right">
          <strong class="row-expense">- ${formatBRL(item.amount)}</strong>
          <button type="button" onclick="deleteExpense('${item.uid}')" class="mini-btn mini-btn-del" title="Remover gasto">
            ✕
          </button>
        </div>
      </article>
    `).join("");
  }

  const listEl = document.getElementById("deliveriesList");

  if (deliveries.length === 0) {
    listEl.innerHTML = `
      <div class="empty-state">
        <strong>Nenhuma entrega registrada hoje</strong>
        <p style="margin-top:6px;">Toque no valor da taxa acima sempre que finalizar uma entrega.</p>
      </div>
    `;
    return;
  }

  listEl.innerHTML = deliveries.map((item, idx) => {
    const numSeq = deliveries.length - idx;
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
          <button type="button" onclick="deleteDelivery('${item.uid}')" class="mini-btn mini-btn-del" title="Remover entrega">
            ✕
          </button>
        </div>
      </article>
    `;
  }).join("");
}

// ==========================================================
// RENDERIZAÇÃO DO HISTÓRICO DE DIAS
// ==========================================================
function renderHistory() {
  const totalDays = historyDays.length;
  const totalDeliv = historyDays.reduce((acc, d) => acc + (Number(d.count) || 0), 0);
  const totalProfit = historyDays.reduce((acc, d) => acc + (Number(d.profit) || 0), 0);

  document.getElementById("histDaysCount").innerText = String(totalDays);
  document.getElementById("histDeliveriesCount").innerText = String(totalDeliv);
  const histProfitEl = document.getElementById("histTotalProfit");
  histProfitEl.innerText = formatBRL(totalProfit);
  histProfitEl.className = totalProfit < 0 ? "text-red-light" : "text-green";

  const listEl = document.getElementById("historyList");
  if (historyDays.length === 0) {
    listEl.innerHTML = `
      <div class="empty-state">
        <strong>Nenhum dia salvo no histórico ainda</strong>
        <p style="margin-top:6px;">Ao encerrar um turno, clique em <strong>Salvar e Zerar Dia</strong> para guardar o resumo aqui.</p>
      </div>
    `;
    return;
  }

  listEl.innerHTML = historyDays.map(day => {
    const profitColor = Number(day.profit) < 0 ? "text-red" : "row-fee";
    const diariaVal = Number(day.diaria) || 0;
    const diariaBadge = diariaVal > 0 ? `<span class="diaria-pill">Diária ${formatBRL(diariaVal)}</span>` : "";
    const feesVal = day.feesTotal !== undefined ? day.feesTotal : day.gross;

    return `
      <article class="history-day-card" onclick="openHistoryDetail('${day.id}')">
        <div class="history-day-top">
          <div>
            <div class="history-title-line">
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
          <button type="button" onclick="event.stopPropagation(); deleteHistoryDay('${day.id}')" class="mini-btn mini-btn-del" title="Excluir dia do histórico">
            ✕
          </button>
        </div>
      </article>
    `;
  }).join("");
}

function openHistoryDetail(dayId) {
  const day = historyDays.find(d => d.id === dayId);
  if (!day) return;

  const diariaVal = Number(day.diaria) || 0;
  const feesVal = day.feesTotal !== undefined ? day.feesTotal : day.gross;

  document.getElementById("histDetailTitle").innerText = `Dia ${day.dateLabel}`;
  document.getElementById("histDetailSubtitle").innerText = `Encerrado às ${day.closedAt}`;

  const deliveriesHtml = (day.deliveries && day.deliveries.length > 0)
    ? day.deliveries.slice().reverse().map((item, idx) => `
        <div class="detail-item-row">
          <span>Entrega #${idx + 1} (${item.time})</span>
          <strong class="row-fee">+ ${formatBRL(item.fee)}</strong>
        </div>
      `).join("")
    : `<p class="detail-empty">Sem entregas registradas.</p>`;

  const expensesHtml = (day.expenses && day.expenses.length > 0)
    ? day.expenses.map(exp => `
        <div class="detail-item-row">
          <span>${exp.desc || "Gasto"} (${exp.time})</span>
          <strong class="text-red">- ${formatBRL(exp.amount)}</strong>
        </div>
      `).join("")
    : `<p class="detail-empty">Nenhum gasto lançado nesse dia.</p>`;

  document.getElementById("histDetailBody").innerHTML = `
    <div class="closing-row">
      <span>Entregas feitas</span>
      <strong>${day.count}</strong>
    </div>
    <div class="closing-row">
      <span>Total em taxas</span>
      <strong class="text-blue-dark">${formatBRL(feesVal)}</strong>
    </div>
    <div class="closing-row">
      <span>(+) Diária do dia</span>
      <strong class="text-blue-dark">${formatBRL(diariaVal)}</strong>
    </div>
    <div class="closing-row">
      <span>(-) Gastos do dia</span>
      <strong class="text-red">${formatBRL(day.totalExpenses)}</strong>
    </div>
    <div class="closing-total-box">
      <span>LUCRO LÍQUIDO</span>
      <strong>${formatBRL(day.profit)}</strong>
    </div>

    <div class="detail-block">
      <h4>Entregas</h4>
      ${deliveriesHtml}
    </div>

    <div class="detail-block">
      <h4>Gastos</h4>
      ${expensesHtml}
    </div>
  `;

  document.getElementById("historyDetailModal").classList.remove("hidden");
}

function closeHistoryDetail() {
  document.getElementById("historyDetailModal").classList.add("hidden");
}

function deleteHistoryDay(dayId) {
  const idx = historyDays.findIndex(d => d.id === dayId);
  if (idx === -1) return;
  if (!confirm("Remover este dia do histórico?")) return;
  historyDays.splice(idx, 1);
  saveState();
  renderHistory();
  showToast("Dia removido do histórico.");
}

function clearAllHistory() {
  if (historyDays.length === 0) {
    showToast("O histórico já está vazio.");
    return;
  }
  if (!confirm("Apagar todo o histórico de dias anteriores?")) return;
  historyDays = [];
  saveState();
  renderHistory();
  showToast("Histórico apagado.");
}

// ==========================================================
// REGISTRAR ENTREGAS
// ==========================================================
function addDelivery(feeValue) {
  const fee = Number(feeValue) || 0;
  if (fee <= 0) return;

  const now = new Date();
  const timeStr = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

  deliveries.unshift({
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
  document.getElementById("customFeeModal").classList.remove("hidden");
  setTimeout(() => {
    document.getElementById("customFeeInput").focus();
  }, 80);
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
  const idx = deliveries.findIndex(d => d.uid === uid);
  if (idx === -1) return;
  if (!confirm("Remover esta entrega da contagem?")) return;
  deliveries.splice(idx, 1);
  saveState();
  renderAll();
  showToast("Entrega removida.");
}

// ==========================================================
// REGISTRAR GASTOS DO DIA
// ==========================================================
function openExpenseModal() {
  document.getElementById("expenseForm").reset();
  document.getElementById("expenseModal").classList.remove("hidden");
  setTimeout(() => {
    document.getElementById("expenseAmountInput").focus();
  }, 80);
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

  expenses.unshift({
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
  const idx = expenses.findIndex(e => e.uid === uid);
  if (idx === -1) return;
  if (!confirm("Remover este gasto?")) return;
  expenses.splice(idx, 1);
  saveState();
  renderAll();
  showToast("Gasto removido.");
}

// ==========================================================
// FECHAMENTO, SALVAR NO HISTÓRICO E ZERAR
// ==========================================================
function openClosingModal() {
  const { count, feesTotal, diaria, gross, totalExpenses, profit, avg } = getTotals();
  const now = new Date();
  const dateStr = now.toLocaleDateString("pt-BR");

  document.getElementById("closingDateText").innerText = `Resumo de ${dateStr}`;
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
    `📊 *Fechamento das Entregas (${dateStr})*`,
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
  if (deliveries.length === 0 && expenses.length === 0 && dailyRate === 0) {
    showToast("Não há registros hoje para salvar.");
    return;
  }
  if (!confirm("Salvar o resumo de hoje no Histórico e zerar o dia atual?")) return;

  const { count, feesTotal, diaria, gross, totalExpenses, profit, avg } = getTotals();
  const now = new Date();
  const dateLabel = now.toLocaleDateString("pt-BR");
  const closedAt = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

  historyDays.unshift({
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
    deliveries: deliveries.slice(),
    expenses: expenses.slice()
  });

  deliveries = [];
  expenses = [];
  dailyRate = 0;
  saveState();
  renderAll();
  showToast("Dia salvo no histórico e zerado!");
}

function resetDayDataWithoutSaving() {
  if (deliveries.length === 0 && expenses.length === 0 && dailyRate === 0) {
    showToast("O dia já está zerado.");
    return;
  }
  if (!confirm("Zerar entregas, diária e gastos de hoje sem salvar no histórico?")) return;
  deliveries = [];
  expenses = [];
  dailyRate = 0;
  saveState();
  renderAll();
  showToast("Dia zerado.");
}

// ==========================================================
// PWA, REDE, SOM E TOAST
// ==========================================================
window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  deferredInstallPrompt = event;
  const installBtn = document.getElementById("installAppBtn");
  if (installBtn) installBtn.classList.remove("hidden");
});

async function installApp() {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  const { outcome } = await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  const installBtn = document.getElementById("installAppBtn");
  if (installBtn) installBtn.classList.add("hidden");
  if (outcome === "accepted") {
    showToast("App instalado!");
  }
}

window.addEventListener("appinstalled", () => {
  deferredInstallPrompt = null;
  const installBtn = document.getElementById("installAppBtn");
  if (installBtn) installBtn.classList.add("hidden");
});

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
