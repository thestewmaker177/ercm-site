// TradingView embed configurations, all in one place.
// These are TradingView's script embeds. They load in the visitor's
// browser and update themselves; each has a plain link fallback for
// visitors without JavaScript or if TradingView fails to load.
//
// VERIFY ON DEPLOY: TradingView's current widget builder needs a
// signed-in browser, so the TSX settings below could not be checked
// from the build environment. If a TSX widget renders empty, generate
// the embed in TradingView's builder and copy its settings here.

export interface WidgetDef {
  id: string;
  title: string;
  script: string;            // file under s3.tradingview.com/external-embedding/
  config: Record<string, unknown>;
  height: number;            // px, reserved so the page doesn't jump while loading
  fallbackUrl: string;       // where the plain link goes
  attribution: string;       // "by TradingView" link text (TradingView's terms require attribution)
  verified: boolean;         // false = settings not yet confirmed rendering on the live site
}

const base = { locale: 'en', colorTheme: 'light', isTransparent: false, width: '100%', height: '100%' };

const heatmap = (dataSource: string, exchanges: string[] = []) => ({
  ...base,
  exchanges,
  dataSource,
  grouping: 'sector',
  blockSize: 'market_cap_basic',
  blockColor: 'change',
  symbolUrl: '',
  hasTopBar: false,
  isDataSetEnabled: false,
  isZoomEnabled: true,
  hasSymbolTooltip: true,
  isMonoSize: false,
});

const TSX_ENERGY = [
  ['TSX:CNQ', 'Canadian Natural'], ['TSX:SU', 'Suncor'], ['TSX:CVE', 'Cenovus'], ['TSX:IMO', 'Imperial Oil'],
  ['TSX:TOU', 'Tourmaline'], ['TSX:ARX', 'ARC Resources'], ['TSX:ENB', 'Enbridge'], ['TSX:TRP', 'TC Energy'],
  ['TSX:PPL', 'Pembina'], ['TSX:XEG', 'iShares TSX Energy ETF'],
];

export const HEATMAPS: WidgetDef[] = [
  {
    id: 'tsx', title: 'TSX by sector', script: 'embed-widget-stock-heatmap.js',
    config: heatmap('AllCA', ['TSX']), height: 560,
    fallbackUrl: 'https://www.tradingview.com/heatmap/stock/', attribution: 'Stock heatmap', verified: false,
  },
  {
    id: 'spx', title: 'S&P 500 by sector', script: 'embed-widget-stock-heatmap.js',
    config: heatmap('SPX500'), height: 560,
    fallbackUrl: 'https://www.tradingview.com/heatmap/stock/', attribution: 'Stock heatmap', verified: true,
  },
  {
    id: 'tsx-energy', title: 'TSX energy', script: 'embed-widget-market-quotes.js',
    config: {
      ...base, showSymbolLogo: true,
      symbolsGroups: [{ name: 'TSX energy', symbols: TSX_ENERGY.map(([name, displayName]) => ({ name, displayName })) }],
    },
    height: 520, fallbackUrl: 'https://www.tradingview.com/markets/stocks-canada/sectorandindustry-sector/energy-minerals/', attribution: 'Market quotes', verified: false,
  },
  {
    id: 'fx', title: 'Currencies', script: 'embed-widget-forex-heat-map.js',
    config: { ...base, currencies: ['CAD', 'USD', 'EUR', 'GBP', 'JPY', 'CHF', 'AUD', 'CNY'] },
    height: 460, fallbackUrl: 'https://www.tradingview.com/markets/currencies/forex-heat-map/', attribution: 'Forex heatmap', verified: true,
  },
];

export const ECONOMIC_CALENDAR: WidgetDef = {
  id: 'econ-calendar', title: 'Economic calendar', script: 'embed-widget-events.js',
  config: { ...base, importanceFilter: '0,1', countryFilter: 'ca,us' },
  height: 600, fallbackUrl: 'https://www.tradingview.com/economic-calendar/', attribution: 'Economic calendar', verified: true,
};
