const get = (id) => document.getElementById(id);
const money = (value) =>
  value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
let currentText = "";
let rows = [];
let flaggedOnly = false;

function renderTable() {
  get("all").classList.toggle("active", !flaggedOnly);
  get("flagged").classList.toggle("active", flaggedOnly);
  const visible = rows.filter((row) => !flaggedOnly || row[4]);
  get("rows").innerHTML = visible
    .map(
      ([day, hour, category, amount, reason]) =>
        `<tr><td>${day}</td><td>${String(hour).padStart(2, "0")}:00</td><td>${category}</td>
    <td>${money(amount)}</td><td>${reason ? '<span class="tag">' + reason + "</span>" : "—"}</td></tr>`,
    )
    .join("");
  get("empty").textContent = visible.length ? "" : "No matching transactions.";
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
  rows = data.rows;
  flaggedOnly = false;
  const totals = {
    Market: 0,
    Restaurant: 0,
    Online: 0,
    Fuel: 0,
    Electronics: 0,
  };
  let total = 0;
  for (const row of rows) {
    const cents = Math.round(row[3] * 100);
    total += cents;
    totals[row[2]] += cents;
  }
  get("source").textContent =
    name + " · " + rows.length + " valid transactions";
  get("warnings").textContent =
    data.errors.join(" • ") || "All rows passed validation.";
  const stats = [
    ["Total spend", money(total / 100)],
    ["Average", rows.length ? money(total / rows.length / 100) : "—"],
    ["Largest", rows.length ? money(Math.max(...rows.map((r) => r[3]))) : "—"],
    ["Flagged", rows.filter((r) => r[4]).length],
  ];
  get("metrics").innerHTML = stats
    .map(([k, v]) => `<article><small>${k}</small><b>${v}</b></article>`)
    .join("");
  get("bars").innerHTML = Object.entries(totals)
    .sort((a, b) => b[1] - a[1])
    .map(
      ([k, v]) =>
        `<div class="bar">${k}<strong>${money(v / 100)}</strong></div><div class="track"><i style="width:${total ? (v / total) * 100 : 0}%"></i></div>`,
    )
    .join("");
  renderTable();
}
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
get("all").onclick = () => {
  flaggedOnly = false;
  renderTable();
};
get("flagged").onclick = () => {
  flaggedOnly = true;
  renderTable();
};
get("demo").onclick = () =>
  run(async () =>
    analyze(await (await request("/sample")).text(), "Demo month"),
  );
get("demo").click();
