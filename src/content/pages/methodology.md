---
title: How we build and test indicators
summary: Every Quant Lab indicator goes through a test that is written down before it runs, on about 300 instruments across six asset classes, with every setting we tried counted against it. This page explains the test and how to read the results.
updated: 2026-12-05
placeholder: true
---

## Why we test this way

An indicator tuned on one chart almost always looks good on that chart. That says more about the tuning than about the indicator. The question we care about is whether it behaves the same way on markets it has never seen.

There is a second, harder problem. We test hundreds of indicators, and the best of hundreds will look good by luck alone. So the test is built to separate skill from luck, not just to find the highest number. We publish what comes out, including results that disappoint.

## The rules come first

Before the first indicator is run, the instruments, the pass/fail rules and the score weights are written down and frozen. If we ever change them, that counts as a new test and is logged as one, so a disappointing result cannot be fixed by moving the goalposts.

## The test universe

About 300 instruments on daily bars, in six asset classes:

| Class | Instruments | Weight |
|---|---:|---:|
| US stocks (all 11 sectors, three size groups, drawn at random) | 160 | 25% |
| Equity ETFs and indices, including the S&P/TSX | 60 | 20% |
| Rates and credit (Treasury, inflation-linked, corporate and high-yield bond funds) | 25 | 15% |
| Currencies (majors, and the US dollar against the Canadian dollar and others) | 25 | 15% |
| Commodities (gold, silver, oil, natural gas, agriculture, base metals) | 25 | 15% |
| Crypto (Bitcoin, Ethereum, XRP and five others with at least five years of history) | 8 | 10% |

Results are combined using the weights above, so no single class can carry an indicator. Crypto gets the least weight because its histories are short and its coins tend to move together.

Two things are held back from all development work and used only once, at the end: the most recent years of data (2023 onward), and a fifth of the instruments. Finalists are also run on our original 240-instrument TradingView set, so new results can be compared with older ones.

## How a test runs

1. **Intake checks.** The indicator's own Pine Script is run outside TradingView, and its signals must match TradingView's on at least 99.9% of bars. Two automatic checks follow. The first removes future bars and confirms no past signal changes, which catches look-ahead and repainting. The second runs the indicator on random data with no trend, where it should find nothing; if it does, there is a bug.
2. **Screen.** Every indicator is run at 64 settings on every instrument. We score each setting together with its nearest neighbours, never the single best one, so an indicator only scores well if nearby settings work too. Near-duplicate indicators are grouped so one idea cannot win three times.
3. **Validate.** Indicators that pass the screen are tested on many different train-and-test splits of history (combinatorial purged cross-validation). Settings are chosen on one part of history and measured on another, with a one-month gap between them. They are also tested in high- and low-volatility periods, bear markets, rising and falling rates, named crises such as 2008, 2020 and 2022, different start dates, doubled and quadrupled costs, and a one-day delay in acting on each signal.
4. **Correct for luck.** Three statistical checks adjust for how many indicators and settings were tried: the deflated Sharpe ratio, the probability of backtest overfitting, and false discovery rate control across every indicator tested.
5. **The held-back test.** Finalists are run once on the held-back years and instruments. A failure there is final for that version.
6. **Second engine.** US stock results for finalists are re-checked on a separate backtest engine whose data includes companies that were later delisted, so the result does not depend on testing only the survivors.

## How trades are simulated

- A signal on today's close is acted on at the next day's open.
- Positions are long or in cash, and cash earns the three-month Treasury bill rate.
- Costs are charged on every trade, per side: 5 basis points for US stocks, 3 for large ETFs, 10 for smaller ETFs, 2 for currencies and 40 for crypto. Each indicator also reports its **break-even cost**: the cost at which its advantage disappears.

## What we measure

The main measure is **ΔSharpe**: the indicator's Sharpe ratio minus the Sharpe ratio of simply buying and holding the same instrument, after costs, on data the settings were not chosen on. An indicator has to beat holding the asset, adjusted for risk, not just make money in a rising market.

Each indicator page also reports annual return, volatility, maximum drawdown, how much it reduced drawdowns compared with buy-and-hold, time in the market, trades per year, win rate, profit factor and the Sortino ratio.

## Pass/fail gates

An indicator must clear every gate:

- **Integrity:** passes the intake checks above.
- **Activity:** trades between 1 and 50 times a year and is in the market between 15% and 95% of the time.
- **Breadth:** beats buy-and-hold on at least 55% of instruments, and in at least four of the six asset classes.
- **Costs:** still beats buy-and-hold with costs doubled.
- **Settings:** nearby settings keep at least half of the best result, and at least 60% of all settings tried beat buy-and-hold.
- **Time:** beats buy-and-hold in at least four of the five complete test paths through history.
- **Statistics:** survives all three luck corrections.

These are starting values. Before any real indicator is scored, they are checked on simulated data: pure noise should almost never pass, and data with a known trend planted in it should.

## The robustness score

Indicators that clear every gate get a score from 0 to 100, which ranks them against each other:

| Part | Weight | What it rewards |
|---|---:|---|
| Breadth | 25% | Working across instruments and classes, including the weakest class |
| Performance | 20% | Size of the advantage over buy-and-hold, and drawdowns avoided |
| Stability over time | 15% | Consistency across test paths and market regimes |
| Settings | 15% | A broad plateau of good settings rather than one sharp peak |
| Statistical confidence | 15% | How clearly the result survives the luck corrections |
| Practicality | 10% | Tolerance of higher costs and of a delay in acting |

Breadth carries the most weight because luck rarely produces the same result in six asset classes at once. Performance carries less than you might expect because it is the number most inflated by testing hundreds of ideas. The ranking is recalculated under 1,000 random variations of these weights, and each page reports how stable the indicator's rank is.

## Verdicts

Each indicator page shows one overall verdict for the version tested:

- **Robust:** clears every gate, including the held-back test.
- **Mixed:** clears the intake checks and the breadth gate, but fails at least one later gate. Useful in places, not everywhere.
- **Not robust:** does not beat buy-and-hold across enough instruments or asset classes.
- **Not yet tested:** the indicator has not been through the full test.

An indicator that fails the intake checks is fixed before it is tested, not given a verdict.

## What every indicator page shows

- What the indicator measures and the intuition behind it, in plain English before any code.
- Its parameters and their defaults.
- A chart, and a link to the live script on TradingView.
- The version tested, the test date, the verdict, the score, each gate's result and a results table by asset class.

When a new version changes the results, the page is updated with the new test, version and date.

## Indicator status

- **In development:** being built; not yet tested.
- **In testing:** going through the robustness test.
- **Published:** tested, documented and released on TradingView.
- **Retired:** no longer maintained. The page stays up so the record is complete.

## Limits

Backtested results are hypothetical. They are produced with the benefit of hindsight, do not reflect actual trading, and do not include all costs, slippage or market conditions. The luck corrections reduce the chance that a result is a fluke; they do not remove it. A robust result on past data does not mean an indicator will work in future. Nothing in the Quant Lab is investment advice.
