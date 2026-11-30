// AGRI-01 / POP-INEQ-01: 1836 starting-world calibration of food output and regional income (both modes).
//
// FOOD_TARGET: local food output ÷ food need in 1836. The farm model gives every farm worker nearly the same output
// (productivity elasticity 0.15), so before this the world produced 1.34× its food need while Britain (0.52), the
// USA (0.83) and Ireland (0.54) were short — the reverse of history. Each region's output is now scaled once, at the
// start, to these targets; later technology, population and harvests move it freely. Design targets from the record
// (ChatGPT CG-155 / CG-156, docs/research/): Ireland produced ~3,870 kcal per person a day around 1840–45, 72 % of it
// potatoes, and exported grain to Britain (Clark 2005 p. 28); Britain imported little grain in the 1830s outside
// Ireland, about a tenth of its need; the USA, Russia, Prussia and Egypt exported grain. Default 1.0: food need is the
// whole demand in the model, so any general margin becomes a world glut (1.05 kept the world price on its floor).
export const FOOD_TARGET = {
  default: 1.0,
  country: { USA: 1.08, RUS: 1.08, PRU: 1.08, EGY: 1.05 } as Record<string, number>,
  region: { GBR_CON: 1.25, GBR_MUN: 1.25, GBR_DUB: 1.25, GBR_ULS: 1.25 } as Record<string, number>,
  /** Great Britain proper (regions of these cultures owned by GBR): fed partly from Ireland. */
  britainCultures: ['english', 'scottish', 'welsh', 'scottish_gaelic'],
  britain: 0.9,
  min: 0.25, max: 4,
};

// REGION_INCOME_1836: income per head of a region relative to others of the same country. Listed regions are
// normalised by population among themselves and unlisted regions stay 1, except for countries in
// INCOME_RELATIVE_TO_UNLISTED, whose values are already relative to the unlisted regions (Ireland against Britain:
// normalising over the whole United Kingdom would lift Britain and its colonies, e.g. Ceylon, above the national level). Sources (ChatGPT CG-156): Ireland ~½ of Britain (Clark 2005 p. 26) and
// provinces from Mokyr, Why Ireland Starved, Table 2.1 (Ulster 4.19, Leinster 4.51, Munster 4.20, Connaught 3.69 £);
// USA, Easterlin 1840 index (New England 132, Middle Atlantic 136, East North Central 67, West North Central 75,
// South Atlantic 70, East South Central 73, West South Central 144); Prussia, Ziblatt 1849 GDP per head (Brandenburg
// 680, Rhineland 621, Westphalia 517, Silesia 498, Pomerania 458, Posen 384 RM); Italian states, Federico et al. 1850
// (Piedmont 1,460, Liguria 1,979, Sardinia 665, Campania 818, Apulia 593, Sicily 819, Lazio 1,191, Emilia 1,071 $).
const IRL = 0.5 / 4.19;
export const REGION_INCOME_1836: Record<string, number> = {
  GBR_ULS: 4.19 * IRL, GBR_DUB: 4.51 * IRL, GBR_MUN: 4.2 * IRL, GBR_CON: 3.69 * IRL,
  USA_NEN: 1.32, USA_NEM: 1.32, USA_NYS: 1.36, USA_NJE: 1.36, USA_PEN: 1.36,
  USA_OHI: 0.67, USA_IND: 0.67, USA_ILL: 0.67, USA_MIC: 0.67, USA_WIS: 0.67, USA_MIO: 0.75,
  USA_MAR: 0.7, USA_VIR: 0.7, USA_NCA: 0.7, USA_SCA: 0.7, USA_GEO: 0.7, USA_FLA: 0.7,
  USA_ALA: 0.73, USA_MIS: 0.73, USA_TEN: 0.73, USA_KEN: 0.73, USA_LOU: 1.44, USA_ARK: 1.44,
  PRU_BRA: 680 / 526, PRU_RHI: 621 / 526, PRU_WES: 517 / 526, PRU_SIL: 498 / 526, PRU_POM: 458 / 526, PRU_POS: 384 / 526,
  SAR_PIE: 1.46, SAR_LIG: 1.979, SAR_SAR: 0.665,
  SIC_NAP: 0.818, SIC_ABR: 0.818, SIC_APU: 0.593, SIC_CAL: 0.593, SIC_SIC: 0.819, SIC_SIE: 0.819,
  PAP_ROM: 1.191, PAP_UMB: 1.191, PAP_ROG: 1.071,
};

export const INCOME_RELATIVE_TO_UNLISTED = new Set(['GBR']);
