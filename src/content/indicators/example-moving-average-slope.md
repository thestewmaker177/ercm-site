---
name: "Example: moving-average slope"
summary: "Placeholder showing the indicator page layout. A textbook trend measure, not an ERCM indicator and not tested."
status: In development
measures: |
  The direction and steepness of a moving average: whether price, smoothed over a set number of bars, is rising, falling or flat.
intuition: |
  A moving average lags price, but its *slope* turns before the average crosses price. Reading the slope gives an earlier, smoother read on trend than the average alone.
logic: |
  1. Take a simple moving average of closing prices over the chosen length.
  2. Compare today's average with its value a few bars ago.
  3. If the difference is above a small threshold, the trend is up; below the negative threshold, down; otherwise flat.
parameters:
  - name: Length
    default: "50"
    description: Number of bars in the moving average.
  - name: Lookback
    default: "5"
    description: How many bars back to compare the average against.
  - name: Threshold
    default: "0.1%"
    description: Minimum change to count as up or down rather than flat.
version: ""
access: Open source
tradingviewUrl: ""
scriptUrl: ""
chartImage: ""
chartCaption: ""
verdict: Not yet tested
testedOn: ""
robustness: ""
date: ""
authors:
  - placeholder-analyst
draft: false
placeholder: true
---
