---
title: How we build and test indicators
summary: Every Quant Lab indicator is tested on 240 instruments it was not designed on, with its parameters fixed, before we publish it. This page explains the test and how to read the results.
updated: 2026-12-02
placeholder: true
---

## Why we test this way

An indicator tuned on one chart almost always looks good on that chart. That says more about the tuning than about the indicator. The question we care about is whether it behaves the same way on markets it has never seen.

So every indicator is run, with its published default settings and no per-instrument adjustments, across a broad and deliberately mixed set of instruments. We publish what comes out, including results that disappoint.

## The test universe

- **240 instruments**, split into **6 universes of 40**: five equity universes and one commodities universe.
- Bitcoin, Ethereum and XRP sit inside one of the equity universes rather than forming their own. Crypto has short price histories and its assets move closely together, so a separate crypto universe would count largely the same result many times over.
- **To be confirmed:** the list of instruments in each universe, or a link to it.

## How a test runs

1. Parameters are fixed at the published defaults before testing starts. Nothing is re-tuned per instrument or per universe.
2. The indicator runs through ERCM's robustness tester on TradingView, one universe at a time.
3. Each instrument's result is recorded from the tester's log into a tracking spreadsheet, and the full table is published on the indicator's page.
4. **To be confirmed:** the timeframe (for example, daily bars) and the date range tested.

## What we measure

**To be confirmed:** the measures the tester reports for each instrument, and how they are summarised across each universe and across all 240.

## Verdicts

Each indicator page shows one overall verdict for the version tested:

- **Robust:** **To be confirmed:** the rule.
- **Mixed:** **To be confirmed:** the rule.
- **Not robust:** **To be confirmed:** the rule.
- **Not yet tested:** the indicator has not been through the full test.

## What every indicator page shows

- What the indicator measures and the intuition behind it, in plain English before any code.
- Its parameters and their defaults.
- A chart, and a link to the live script on TradingView.
- The version tested, the test date, the verdict and the full results table.

When a new version changes the results, the page is updated with the new test, version and date.

## Indicator status

- **In development:** being built; not yet tested.
- **In testing:** going through the robustness test.
- **Published:** tested, documented and released on TradingView.
- **Retired:** no longer maintained. The page stays up so the record is complete.

## Limits

Backtested results are hypothetical. They are produced with the benefit of hindsight, do not reflect actual trading, and do not include all costs, slippage or market conditions. A robust result on past data does not mean an indicator will work in future. Nothing in the Quant Lab is investment advice.
