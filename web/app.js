"use strict";

const get = (id) => document.getElementById(id);
const categories = ["Market", "Restaurant", "Online", "Fuel", "Electronics"];
const formatter = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const money = (cents) => formatter.format(cents / 100);
const filters = { flagged: false, category: "", day: 0 };
const sort = { field: "day", direction: 1 };
let currentText = "";
let rows = [];

function renderTable() {
  const visible = rows.filter(
    (row) =>
      (!filters.flagged || row.reason) &&
      (!filters.category || row.category === filters.category) &&
      (!filters.day || row.day === filters.day),
  );
  visible.sort((a, b) => {
    const x = a[sort.field],
      y = b[sort.field];
    return (typeof x === "number" ? x - y : x.localeCompare(y)) * sort.direction;
  });

  get("day").hidden = !filters.day;
  get("day").textContent = "Day " + filters.day + " ×";
  get("category").value = filters.category;
  get("all").setAttribute("aria-pressed", !filters.flagged && !filters.category && !filters.day);
  get("flagged").setAttribute("aria-pressed", filters.flagged);
  document
    .querySelectorAll("[data-day]")
    .forEach((button) =>
      button.setAttribute("aria-pressed", Number(button.dataset.day) === filters.day),
    );
  document
    .querySelectorAll("[data-category]")
    .forEach((button) =>
      button.setAttribute("aria-pressed", button.dataset.category === filters.category),
    );
  document.querySelectorAll("[data-sort]").forEach((button) => {
    const th = button.parentElement;
    if (button.dataset.sort === sort.field)
      th.setAttribute("aria-sort", sort.direction === 1 ? "ascending" : "descending");
    else th.removeAttribute("aria-sort");
  });

  get("shown").textContent =
    visible.length === rows.length ? rows.length : visible.length + " of " + rows.length;
  const body = get("rows");
  body.replaceChildren();
  for (const row of visible) {
    const tr = body.insertRow();
    tr.insertCell().textContent = String(row.day).padStart(2, "0");
    tr.insertCell().textContent = String(row.hour).padStart(2, "0") + ":00";
    tr.insertCell().textContent = row.category;
    const note = tr.insertCell();
    note.textContent = row.reason || "—";
    if (row.reason) {
      note.className = "flag";
      const mobileReason = document.createElement("span");
      mobileReason.className = "mobile-reason";
      mobileReason.textContent = row.reason;
      tr.cells[2].append(mobileReason);
    }
    tr.insertCell().textContent = money(row.amount);
  }
  get("empty").textContent = visible.length
    ? ""
    : rows.length
      ? "No matches. Try changing the filters."
      : "No valid transactions. Check the file format and import again.";
}

function dailyChart() {
  const daily = get("daily");
  daily.replaceChildren();
  if (!rows.length) return;
  const days = Array.from({ length: Math.max(...rows.map((row) => row.day)) }, () => ({
    total: 0,
    flagged: 0,
  }));
  for (const row of rows) {
    const day = days[row.day - 1];
    day.total += row.amount;
    if (row.reason) day.flagged += row.amount;
  }
  // Round the maximum up to a readable axis tick in lira.
  const peak = Math.max(...days.map((day) => day.total));
  const unit = 3 * 10 ** Math.max(0, Math.floor(Math.log10(peak / 3)));
  const max = Math.ceil(peak / unit) * unit;
  const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 });
  for (let tick = 0; tick <= 3; tick++) {
    const line = document.createElement("div");
    line.className = "gridline";
    line.style.bottom = (tick / 3) * 100 + "%";
    line.textContent = compact.format((max * tick) / 300);
    daily.append(line);
  }
  days.forEach(({ total, flagged }, index) => {
    const day = index + 1;
    const bar = document.createElement("button");
    bar.dataset.day = day;
    bar.disabled = !total;
    const label =
      "Day " + day + " · ₺" + money(total) + (flagged ? " · ₺" + money(flagged) + " flagged" : "");
    bar.setAttribute("aria-label", label);
    bar.title = label;
    bar.innerHTML = `<i style="height:${(100 * total) / max}%">
      <b style="height:${total ? (100 * flagged) / total : 0}%"></b></i><span>${day}</span>`;
    bar.onclick = () => {
      filters.day = filters.day === day ? 0 : day;
      renderTable();
    };
    daily.append(bar);
  });
}

function categoryChart(total) {
  const amounts = new Map(categories.map((category) => [category, 0]));
  for (const row of rows) amounts.set(row.category, amounts.get(row.category) + row.amount);
  get("bars").replaceChildren();
  for (const [category, value] of [...amounts].sort((a, b) => b[1] - a[1])) {
    const share = total ? (value / total) * 100 : 0;
    const button = document.createElement("button");
    button.dataset.category = category;
    button.innerHTML = `<span>${category}</span><i><b style="width:${share}%"></b></i>
      <strong>${money(value)}</strong><small>${share.toFixed(1)}%</small>`;
    button.onclick = () => {
      filters.category = filters.category === category ? "" : category;
      renderTable();
    };
    get("bars").append(button);
  }
}

async function request(path, options) {
  const result = await fetch(path, options);
  if (!result.ok)
    throw Error(
      result.status === 413
        ? "Maximum file size is 256 KiB."
        : "Request failed. Check the local Java server.",
    );
  return result;
}

async function run(action) {
  get("error").textContent = "";
  const controls = ["demo", "upload", "save"].map(get);
  controls.forEach((button) => (button.disabled = true));
  try {
    await action();
  } catch (error) {
    get("error").textContent = error.message;
  } finally {
    controls.forEach((button) => (button.disabled = false));
    get("save").disabled = !rows.length;
  }
}

async function analyze(body, name) {
  const result = await request("/analyze", { method: "POST", body });
  const data = await result.json();
  currentText = body;
  rows = data.rows.map(([day, hour, category, amount, reason]) => ({
    day,
    hour,
    category,
    amount: Math.round(amount * 100),
    reason,
  }));
  Object.assign(filters, { flagged: false, category: "", day: 0 });
  Object.assign(sort, { field: "day", direction: 1 });
  get("source").textContent = name;
  const n = data.errors.length;
  get("issues").textContent = n ? n + (n === 1 ? " issue" : " issues") : "Checked";
  get("issues").classList.toggle("warn", Boolean(n));
  get("warnings").textContent = data.errors.join("\n") || "All rows passed validation.";

  const total = rows.reduce((sum, row) => sum + row.amount, 0);
  get("total").textContent = "₺" + money(total);
  get("average").textContent = rows.length ? money(Math.round(total / rows.length)) : "—";
  get("largest").textContent = rows.length ? money(Math.max(...rows.map((r) => r.amount))) : "—";
  get("count").innerHTML =
    rows.filter((r) => r.reason).length + " <small>of " + rows.length + "</small>";
  get("metrics").classList.toggle("wide", total >= 100000000);
  dailyChart();
  categoryChart(total);
  renderTable();
}

for (const category of categories) get("category").add(new Option(category));
get("category").onchange = (event) => {
  filters.category = event.target.value;
  renderTable();
};
get("day").onclick = () => {
  filters.day = 0;
  renderTable();
};
get("all").onclick = () => {
  Object.assign(filters, { flagged: false, category: "", day: 0 });
  renderTable();
};
get("flagged").onclick = () => {
  filters.flagged = true;
  renderTable();
};
document.querySelectorAll("[data-sort]").forEach((button) => {
  button.onclick = () => {
    const field = button.dataset.sort;
    sort.direction = sort.field === field ? -sort.direction : field === "amount" ? -1 : 1;
    sort.field = field;
    renderTable();
  };
});
get("checks").onclick = get("help").onclick = () => document.querySelector("dialog").showModal();
get("save").onclick = () =>
  run(async () => {
    const response = await request("/report", {
      method: "POST",
      body: currentText,
    });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(await response.blob());
    link.download = "monthly_report.txt";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 2000);
  });
get("upload").onclick = () => get("file").click();
get("file").onchange = () =>
  run(async () => {
    const file = get("file").files[0];
    get("file").value = "";
    if (!file) return;
    if (file.size > 262144) throw Error("Maximum file size is 256 KiB.");
    await analyze(await file.text(), file.name);
  });
get("demo").onclick = () =>
  run(async () => analyze(await (await request("/sample")).text(), "Sample · transactions.txt"));
get("demo").click();
