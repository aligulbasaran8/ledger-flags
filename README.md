# Ledger Flags — card spending review

One Java analysis engine, two interfaces. Review spending by category, inspect rule-based warnings and export a monthly report from the console or browser.

![Monthly spending dashboard](preview.png)

## Quick start

Use a full JDK 21 with source-file launch support. No build tool, database, API key or third-party Java library is required. Run from the extracted repository root.

```sh
java Ledger.java --web
```

Open [127.0.0.1:8091](http://127.0.0.1:8091). Try **Flagged only**, **Export report**, then **Import .txt**. Stop the server with Ctrl+C. Input is sent to the local Java process and handled in memory. Use synthetic data for demonstrations.

For the interactive console:

```sh
java Ledger.java transactions.txt
```

Choose 1 for average and flags, 2 for totals, 3 for the largest transaction, 4 to write or replace monthly_report.txt in the working directory, or 0 to exit. The default input file is transactions.txt.

## Input

UTF-8 text, no header, one purchase per line. Example:

```text
3 2 Online 1800
8 14 Electronics 8700.00
10 5 Online 1050
```

Fields are day (1–31), hour (0–23), category and positive TL amount (up to ten integer digits and two decimal places, decimal point). Use Market, Restaurant, Fuel, Electronics or Online. Blank lines are ignored. Invalid lines are diagnosed by line number. The first 100 valid purchases are processed. The browser accepts up to 256 KiB.

## Rules and reproducible demo

A transaction is flagged when its amount strictly exceeds three times the mean of all valid purchases, or when the hour is 0–5 inclusive and the amount exceeds 1,000 TL. Java uses BigDecimal and compares before rounding. Equal largest amounts retain the first row. Flags require human review.

The slides show only part of the input. This fixture reconstructs the missing rows with synthetic amounts to match the published examples and totals. It includes 20 valid rows and two deliberate errors.

| Expected output | Value |
| --- | ---: |
| Total / average | 26,000.00 / 1,300.00 TL |
| Market / Restaurant | 2,465.00 / 1,885.00 TL |
| Online / Fuel | 6,400.00 / 4,250.00 TL |
| Electronics | 11,000.00 TL |
| Largest purchase | Day 8, 14:00, 8,700.00 TL |
| Flagged days | 3, 8 and 10 |

## Automated checks

Run `python test.py` with Python 3.10+ and JDK 21. The test harness runs the Java console in a temporary directory. It covers the sample, report export, missing and empty files, bad menu choices, invalid fields, the record cap and exact rule boundaries.

## Origin

AI-assisted reimplementation of the Özyeğin University MIS103 Group 21 presentation, Project P21 (Fall 2026). The original coursework was a group project. This edition adds the web dashboard, decimal arithmetic and automated checks. It uses a list of records in place of parallel arrays while preserving the 100-record limit.
