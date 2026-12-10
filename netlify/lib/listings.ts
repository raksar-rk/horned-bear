// Curated Indian listings. Alpha Vantage covers BSE but not NSE, so this list adds the
// NSE line (and the investor-relations domain) for widely followed companies.
// Anything not here is still searchable through Alpha Vantage and the SEC ticker file.
import type { Listing } from "../../shared/types";

type Row = [name: string, nse: string, bse: string | null, ir: string | null, aliases?: string];

const ROWS: Row[] = [
  ["Infosys Limited", "INFY", "500209", "infosys.com", "infy"],
  ["Tata Consultancy Services Limited", "TCS", "532540", "tcs.com", "tata consultancy"],
  ["Wipro Limited", "WIPRO", "507685", "wipro.com"],
  ["HCL Technologies Limited", "HCLTECH", "532281", "hcltech.com", "hcl tech"],
  ["Tech Mahindra Limited", "TECHM", "532755", "techmahindra.com"],
  ["LTIMindtree Limited", "LTIM", "540005", "ltimindtree.com", "lti mindtree"],
  ["Persistent Systems Limited", "PERSISTENT", "533179", "persistent.com"],
  ["Mphasis Limited", "MPHASIS", "526299", "mphasis.com"],
  ["Coforge Limited", "COFORGE", "532541", "coforge.com"],
  ["HDFC Bank Limited", "HDFCBANK", "500180", "hdfcbank.com", "hdfc"],
  ["ICICI Bank Limited", "ICICIBANK", "532174", "icicibank.com", "icici"],
  ["State Bank of India", "SBIN", "500112", "sbi.co.in", "sbi"],
  ["Kotak Mahindra Bank Limited", "KOTAKBANK", "500247", "kotak.com", "kotak"],
  ["Axis Bank Limited", "AXISBANK", "532215", "axisbank.com"],
  ["IndusInd Bank Limited", "INDUSINDBK", "532187", "indusind.com"],
  ["Bank of Baroda", "BANKBARODA", "532134", "bankofbaroda.in"],
  ["Punjab National Bank", "PNB", "532461", "pnbindia.in"],
  ["Yes Bank Limited", "YESBANK", "532648", "yesbank.in"],
  ["IDFC First Bank Limited", "IDFCFIRSTB", "539437", "idfcfirstbank.com"],
  ["Bajaj Finance Limited", "BAJFINANCE", "500034", "bajajfinserv.in"],
  ["Reliance Industries Limited", "RELIANCE", "500325", "ril.com", "ril"],
  ["Reliance Power Limited", "RPOWER", "532939", "reliancepower.co.in"],
  ["Reliance Infrastructure Limited", "RELINFRA", "500390", "rinfra.com"],
  ["ITC Limited", "ITC", "500875", "itcportal.com"],
  ["Larsen & Toubro Limited", "LT", "500510", "larsentoubro.com", "l&t larsen"],
  ["Bharti Airtel Limited", "BHARTIARTL", "532454", "airtel.in", "airtel"],
  ["Hindustan Unilever Limited", "HINDUNILVR", "500696", "hul.co.in", "hul"],
  ["Maruti Suzuki India Limited", "MARUTI", "532500", "marutisuzuki.com"],
  ["Sun Pharmaceutical Industries Limited", "SUNPHARMA", "524715", "sunpharma.com", "sun pharma"],
  ["Asian Paints Limited", "ASIANPAINT", "500820", "asianpaints.com"],
  ["UltraTech Cement Limited", "ULTRACEMCO", "532538", "ultratechcement.com"],
  ["Nestle India Limited", "NESTLEIND", "500790", "nestle.in"],
  ["Titan Company Limited", "TITAN", "500114", "titancompany.in"],
  ["NTPC Limited", "NTPC", "532555", "ntpc.co.in"],
  ["Power Grid Corporation of India Limited", "POWERGRID", "532898", "powergrid.in"],
  ["Oil and Natural Gas Corporation Limited", "ONGC", "500312", "ongcindia.com"],
  ["Coal India Limited", "COALINDIA", "533278", "coalindia.in"],
  ["Tata Steel Limited", "TATASTEEL", "500470", "tatasteel.com"],
  ["JSW Steel Limited", "JSWSTEEL", "500228", "jsw.in"],
  ["Mahindra & Mahindra Limited", "M&M", "500520", "mahindra.com", "mahindra"],
  ["Dr. Reddy's Laboratories Limited", "DRREDDY", "500124", "drreddys.com", "dr reddys"],
  ["Cipla Limited", "CIPLA", "500087", "cipla.com"],
  ["Hero MotoCorp Limited", "HEROMOTOCO", "500182", "heromotocorp.com"],
  ["Britannia Industries Limited", "BRITANNIA", "500825", "britannia.co.in"],
  ["Tata Power Company Limited", "TATAPOWER", "500400", "tatapower.com"],
  ["Info Edge (India) Limited", "NAUKRI", "532777", "infoedge.in", "naukri"],
  ["Adani Enterprises Limited", "ADANIENT", "512599", "adanienterprises.com"],
  ["Adani Ports and Special Economic Zone Limited", "ADANIPORTS", "532921", "adaniports.com", "adani ports"],
  ["Bajaj Finserv Limited", "BAJAJFINSV", "532978", null],
  ["Bajaj Auto Limited", "BAJAJ-AUTO", "532977", "bajajauto.com"],
  ["HDFC Life Insurance Company Limited", "HDFCLIFE", "540777", "hdfclife.com"],
  ["SBI Life Insurance Company Limited", "SBILIFE", "540719", "sbilife.co.in"],
  ["Life Insurance Corporation of India", "LICI", "543526", "licindia.in", "lic"],
  ["Divi's Laboratories Limited", "DIVISLAB", "532488", "divislabs.com", "divis"],
  ["Lupin Limited", "LUPIN", "500257", "lupin.com"],
  ["Zydus Lifesciences Limited", "ZYDUSLIFE", "532321", "zyduslife.com", "cadila"],
  ["Apollo Hospitals Enterprise Limited", "APOLLOHOSP", "508869", "apollohospitals.com"],
  ["Eicher Motors Limited", "EICHERMOT", "505200", "eicher.in", "royal enfield"],
  ["TVS Motor Company Limited", "TVSMOTOR", "532343", "tvsmotor.com"],
  ["Grasim Industries Limited", "GRASIM", "500300", "grasim.com"],
  ["Hindalco Industries Limited", "HINDALCO", "500440", "hindalco.com"],
  ["Vedanta Limited", "VEDL", "500295", "vedantalimited.com"],
  ["Tata Consumer Products Limited", "TATACONSUM", "500800", "tataconsumer.com"],
  ["Avenue Supermarts Limited", "DMART", "540376", "dmartindia.com", "dmart"],
  ["Trent Limited", "TRENT", "500251", "trentlimited.com", "zudio westside"],
  ["Pidilite Industries Limited", "PIDILITIND", "500331", "pidilite.com"],
  ["Dabur India Limited", "DABUR", "500096", "dabur.com"],
  ["Godrej Consumer Products Limited", "GODREJCP", "532424", "godrejcp.com"],
  ["Marico Limited", "MARICO", "531642", "marico.com"],
  ["Havells India Limited", "HAVELLS", "517354", "havells.com"],
  ["Hindustan Aeronautics Limited", "HAL", "541154", "hal-india.co.in"],
  ["Bharat Electronics Limited", "BEL", "500049", "bel-india.in"],
  ["Indian Railway Catering and Tourism Corporation Limited", "IRCTC", "542830", "irctc.co.in"],
  ["Indian Oil Corporation Limited", "IOC", "530965", "iocl.com", "indianoil"],
  ["Bharat Petroleum Corporation Limited", "BPCL", "500547", "bharatpetroleum.in"],
  ["GAIL (India) Limited", "GAIL", "532155", "gailonline.com"],
  ["Jio Financial Services Limited", "JIOFIN", "543940", "jfs.in"],
  ["One 97 Communications Limited", "PAYTM", "543396", "paytm.com", "paytm"],
  ["FSN E-Commerce Ventures Limited", "NYKAA", "543384", "nykaa.com", "nykaa"],
  ["L&T Technology Services Limited", "LTTS", "540115", "ltts.com"],
  ["KPIT Technologies Limited", "KPITTECH", "542651", "kpit.com"],
  ["Tata Elxsi Limited", "TATAELXSI", "500408", "tataelxsi.com"],
  ["Oracle Financial Services Software Limited", "OFSS", "532466", null],
  ["Canara Bank", "CANBK", "532483", null],
  ["Union Bank of India", "UNIONBANK", "532477", null],
  ["The Federal Bank Limited", "FEDERALBNK", "500469", null, "federal bank"],
  ["AU Small Finance Bank Limited", "AUBANK", "540611", null],
  ["Cholamandalam Investment and Finance Company Limited", "CHOLAFIN", "511243", null, "chola"],
  ["Shriram Finance Limited", "SHRIRAMFIN", "511218", null],
  ["Muthoot Finance Limited", "MUTHOOTFIN", "533398", "muthootfinance.com"],
];

export const CURATED: Listing[] = ROWS.flatMap(([name, nse, bse, ir]) => {
  const base = { name, country: "India", currency: "INR", source: "curated" as const, ...(ir ? { irDomain: ir } : {}) };
  const out: Listing[] = [{ ...base, symbol: nse, exchange: "NSE", exchangeName: "National Stock Exchange of India" }];
  if (bse) out.push({ ...base, symbol: bse, exchange: "BSE", exchangeName: "BSE (Bombay Stock Exchange)" });
  return out;
});

// Infosys also lists ADSs on the NYSE; included so "INFY" shows the real ambiguity.
CURATED.push({
  name: "Infosys Limited (ADS)",
  symbol: "INFY",
  exchange: "NYSE",
  exchangeName: "New York Stock Exchange",
  country: "United States",
  currency: "USD",
  source: "curated",
  irDomain: "infosys.com",
});

const ALIASES = new Map<string, string>(ROWS.map(([name, nse, , , a]) => [nse, `${name} ${a ?? ""}`.toLowerCase()]));

function norm(s: string) {
  return s.toLowerCase().replace(/\b(limited|ltd|inc|plc|corp(oration)?|company)\b\.?/g, "").replace(/[^a-z0-9&]+/g, " ").trim();
}

export function searchCurated(q: string): Listing[] {
  const n = norm(q);
  if (!n) return [];
  const upper = q.trim().toUpperCase();
  return CURATED.filter((l) => {
    if (l.symbol.toUpperCase() === upper) return true;
    const nseSym = l.exchange === "NSE" ? l.symbol : CURATED.find((x) => x.name === l.name && x.exchange === "NSE")?.symbol ?? "";
    const hay = norm(`${l.name} ${ALIASES.get(nseSym) ?? ""}`);
    return n.length >= 3 && (hay.includes(n) || n.split(" ").every((w) => w.length > 1 && hay.split(" ").some((h) => h.startsWith(w))));
  });
}

export function irDomainFor(name: string): string | undefined {
  const n = norm(name);
  return CURATED.find((l) => norm(l.name) === n)?.irDomain;
}
