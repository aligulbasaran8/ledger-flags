# Ledger Flags

Review a month of card purchases in a browser or a terminal. Both interfaces use the same Java code to validate rows, total spending by category and explain which purchases merit a closer look.

![Ledger Flags showing the sample month, category totals and transaction review](preview.png)

## Run locally

Use JDK 21 from the repository root. No build tool, database or third-party Java packages are required.

```sh
java Ledger.java --web
```

Open [127.0.0.1:8091](http://127.0.0.1:8091). Start with the sample, filter to flagged purchases and export a report. Imports are processed in memory by the local Java server. Use synthetic data for the demo. Stop the server with **Ctrl+C**.

Prefer the terminal? Run `java Ledger.java transactions.txt`. Choose **1** for flags, **2** for category totals, **3** for the largest purchase or **4** to write or replace `monthly_report.txt` in the current directory. Choose **0** to exit.

Select a day in the spending chart or a category bar to narrow the table. Combine either with **Flagged only** and sort by amount to check the largest exceptions first. **All** clears the filters. The headline figures and exported report always cover the full statement.

## Why the sample flags three purchases

[transactions.txt](transactions.txt) contains 20 valid purchases totalling **26,000.00 TL**. The mean is 1,300.00 TL, so the high-amount threshold is 3,900.00 TL.

| Day | Time | Category | Amount (TL) | Reason |
| ---: | :--- | :--- | ---: | :--- |
| 3 | 02:00 | Online | 1,800.00 | Above 1,000 TL before 06:00 |
| 8 | 14:00 | Electronics | 8,700.00 | Above three times the mean |
| 10 | 05:00 | Online | 1,050.00 | Above 1,000 TL before 06:00 |

Both comparisons are strict. Exactly 1,000 TL at 05:00 does not trigger the night rule. A purchase of 1,200 TL at 06:00 falls outside the night window. Java uses `BigDecimal` and compares each amount against the unrounded mean. The first purchase wins a tie for largest amount.

A flag is a prompt for human review. The two rejected lines at the end of the sample demonstrate a different issue: an invalid hour and a zero amount. Neither contributes to the totals.

## Import format

Use a UTF-8 text file with one purchase per line, separated by whitespace, without a header.

```text
3 2 Online 1800
8 14 Electronics 8700.00
10 5 Online 1050
```

| Field | Accepted values |
| :--- | :--- |
| Day | 1–31 |
| Hour | 0–23 |
| Category | `Market`, `Restaurant`, `Online`, `Fuel`, `Electronics` |
| Amount in TL | Positive, up to ten integer digits and two decimal places, with a decimal point if needed |

Blank lines are ignored. Invalid rows are reported by line number. The first 100 valid purchases are processed. The browser accepts files up to 256 KiB.

## Checks

```sh
python test.py
node --check web/app.js
```

The Python 3.10+ tests run the Java console in a temporary directory. They check the sample totals, report export, invalid input, the 100-row limit and the exact rule boundaries. Node is only needed for the JavaScript syntax check.

## Credits

Based on **Özyeğin University · MIS103 · Group 21 · Project P21** (Fall 2026). This AI-assisted adaptation of the group assignment adds a browser interface, decimal arithmetic and automated checks. The sample uses synthetic rows to reproduce the totals from the original presentation.
