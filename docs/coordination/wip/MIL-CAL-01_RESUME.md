# Resume: MIL-CAL-01 (uncommitted, branch ccr-b16fd0a6-3q9fmt, HEAD 92e0601)
Done & pushed: MIL-SUPPLY-01 (9e6b20c), MIL-SUPPLY-02 (92e0601).
WIP in working tree (backup: scratchpad/milcal01_wip.patch):
- economy.ts: export SOLDIER {costGdp 2, costBase 100, levyShare 0.2}; SOLDIER_COST(gdpPc, levy) (decentralized levies pay 0.2).
- ai.ts: budgetAI target = revenueGdp*GDP*milShare/SOLDIER_COST (ARMY_AI {deficitHold, revenueGdp 0.045, homeThreat true});
  threatLevel(st,c,homeOnly) exported, homeBorders() via isColonialRegion; peacetime deficit-hold rule (check if it has any effect: run HOLD=0 vs 1; remove if none).
Measurement: scratchpad/cal/armies.mts (env K,B,REV,HOLD,HOME_T,LEVY; args seed endY mode). Baseline HEAD seed1 = cal/k0.35_s1.txt.
 Worktree scratchpad/wt at 92e0601 for baselines (ROOT=$S/wt).
Results (Historical seed1, CoW median ratio by decade 1840..1910): base 3.03 1.85 1.83 2.50 4.00 3.80 3.47 3.17;
 K2/REV0.045/home: 0.74 0.79 0.78 1.12 1.48 1.67 1.39 1.57 (mean|ln| ~0.75 vs 0.7-1.46); GBR ~1.1-1.5x, FRA/PRU ~1x;
 outliers: QNG 3-5x (pop 809M by 1910), USA 3-6x, RUS 1.6-1.9x after 1880 (prof cap 1.2%). Defaults: only CAN (as base). Similarity 1910 94.3 vs 94.1.
TODO: final runs (seeds 1,2 + Sandbox 1886, base seed2/sandbox via wt); tests/army-size.test.ts (cost, GDP anchor: doubling income leaves target, home threat 0 for island GBR with hostile USA); full suite; handoff e38.md (honest outliers); matrix ARMIES; commit/push/read-back.
