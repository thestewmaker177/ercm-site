// Permanent explainer pages, one per event type: /markets/calendar/[slug].
// Educational, evergreen text: it describes how each event works, not
// what any particular release said. Edit here to change the wording.

import type { CatalystKind } from './series';

export interface Explainer {
  slug: string;
  kind: CatalystKind;
  title: string;
  summary: string;
  who: string;
  when: string;
  watch: string[];
  why: string;
  tiles: string[];        // dashboard tile keys this event moves
}

export const EXPLAINERS: Explainer[] = [
  {
    slug: 'earnings', kind: 'earnings', title: 'Company earnings',
    summary: 'A public company reports its results for the last quarter and, often, what it expects next.',
    who: 'The company itself, in a press release and usually a conference call with analysts.',
    when: 'Four times a year, a few weeks after each quarter ends. Canadian and US companies announce the date in advance, typically either before the market opens or after it closes.',
    watch: [
      'Results against expectations: revenue, earnings per share and, for many companies, cash flow.',
      'Guidance: what management now expects for the next quarter or year.',
      'Business-specific drivers. For an energy producer, production volumes and costs; for a bank, credit losses and net interest margin.',
      'What changed in the commentary since the last call.',
    ],
    why: 'Share prices move on surprises. A strong quarter that was already expected can still see the stock fall, and a weak one can see it rise if the outlook improves.',
    tiles: [],
  },
  {
    slug: 'us-cpi', kind: 'us-cpi', title: 'US consumer price index (CPI)',
    summary: 'The headline measure of US consumer inflation: the change in prices of a broad basket of goods and services.',
    who: 'The US Bureau of Labor Statistics.',
    when: 'Monthly, usually in the middle of the following month, at 8:30 a.m. Eastern.',
    watch: [
      'Headline CPI, which includes food and energy.',
      'Core CPI, which excludes them and is a better guide to the underlying trend.',
      'The month-over-month change, which shows the latest pace before it is smoothed into the year-over-year rate.',
      'Shelter and services excluding shelter, the stickiest parts of inflation.',
    ],
    why: 'Inflation drives expectations for Federal Reserve policy, which moves bond yields, the US dollar and the discount rate applied to every stock.',
    tiles: ['us_cpi', 'us_2y', 'us_10y'],
  },
  {
    slug: 'us-jobs', kind: 'us-jobs', title: 'US jobs report',
    summary: 'The monthly Employment Situation report: how many jobs the US economy added and the unemployment rate.',
    who: 'The US Bureau of Labor Statistics.',
    when: 'Monthly, usually on the first Friday, at 8:30 a.m. Eastern.',
    watch: [
      'Nonfarm payrolls: the number of jobs added or lost.',
      'Revisions to the two previous months, which can matter as much as the new number.',
      'The unemployment rate and labour force participation.',
      'Average hourly earnings, a signal for wage-driven inflation.',
    ],
    why: 'The labour market is the clearest read on whether growth is holding up, and it is half of the Federal Reserve’s mandate.',
    tiles: ['us_payrolls', 'us_unrate', 'us_2y'],
  },
  {
    slug: 'us-gdp', kind: 'us-gdp', title: 'US gross domestic product (GDP)',
    summary: 'The broadest measure of US economic output, reported as an annualized quarterly growth rate.',
    who: 'The US Bureau of Economic Analysis.',
    when: 'Quarterly, with an advance estimate about a month after the quarter ends, followed by two revisions.',
    watch: [
      'Real growth against expectations.',
      'Consumer spending, the largest component.',
      'Business investment and inventories, which swing the headline.',
      'Revisions to earlier estimates.',
    ],
    why: 'GDP confirms or contradicts the growth story told by monthly data. Because it arrives late, markets often react more to its details than to the headline.',
    tiles: [],
  },
  {
    slug: 'us-pce', kind: 'us-pce', title: 'US PCE inflation',
    summary: 'The personal consumption expenditures price index, released with the Personal Income and Outlays report.',
    who: 'The US Bureau of Economic Analysis.',
    when: 'Monthly, near the end of the following month.',
    watch: [
      'Core PCE, which excludes food and energy.',
      'How it compares with what CPI already implied, since much of PCE can be estimated in advance from CPI and producer prices.',
      'Personal income and spending, which come out at the same time.',
    ],
    why: 'Core PCE is the inflation measure the Federal Reserve targets at 2%, so it anchors how the market reads Fed policy.',
    tiles: ['us_core_pce'],
  },
  {
    slug: 'fomc', kind: 'fomc', title: 'FOMC rate decision',
    summary: 'The Federal Reserve’s Federal Open Market Committee sets the target range for the federal funds rate.',
    who: 'The Federal Open Market Committee of the US Federal Reserve.',
    when: 'Eight scheduled meetings a year. The statement is released at 2:00 p.m. Eastern on the last day of the meeting, followed by the Chair’s press conference.',
    watch: [
      'The rate decision itself, and whether it was unanimous.',
      'Changes in the statement’s wording from the previous meeting.',
      'At four meetings a year, the Summary of Economic Projections, including the "dot plot" of members’ rate expectations.',
      'The Chair’s answers on the outlook in the press conference.',
    ],
    why: 'The fed funds rate is the anchor for short-term rates worldwide. Expectations for its path move Treasury yields, the US dollar and equity valuations, including Canadian assets.',
    tiles: ['us_fedfunds', 'us_2y', 'us_10y', 'usd_broad'],
  },
  {
    slug: 'boc', kind: 'boc', title: 'Bank of Canada rate decision',
    summary: 'The Bank of Canada sets its policy interest rate, the target for the overnight rate.',
    who: 'The Bank of Canada’s Governing Council.',
    when: 'Eight scheduled dates a year, at 9:45 a.m. Eastern. Four of them come with the quarterly Monetary Policy Report and a press conference.',
    watch: [
      'The rate decision and the explanation in the press release.',
      'Forward guidance: hints about the next move.',
      'In Monetary Policy Report months, the Bank’s forecasts for growth and inflation.',
      'What the Bank says about core inflation measures such as CPI-trim and CPI-median.',
    ],
    why: 'The policy rate sets borrowing costs across Canada, from variable-rate mortgages to corporate credit, and moves the Canadian dollar and Government of Canada bond yields.',
    tiles: ['ca_policy', 'ca_2y', 'ca_cpi_trim', 'ca_cpi_median', 'usdcad'],
  },
];

export const EXPLAINER_BY_KIND = Object.fromEntries(EXPLAINERS.map((e) => [e.kind, e])) as Partial<Record<CatalystKind, Explainer>>;
