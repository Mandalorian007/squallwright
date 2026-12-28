// The Daily Squall (D-014): one seeded battle per UTC day, the same for everyone, offline.
//
//   const today = utcDateKey(new Date());            // the shell reads the clock, nothing else
//   const daily = dailySetup(content, today);        // map, loadout, weather, BattleSetup
//   controller.reset(battleState(rules, daily.battle));
//   ...when the battle is over:
//   const result = dailyResult(daily, state.battle, track.losses());
//   const record = recordResult(dailySave, result);  // best per date, attempts
//   shareText(record.days[today].best, daily.number); copyText(text);
//   reportDaily(result, emit);                       // inert while the hub URL is null

export {
  addDays,
  dayIndex,
  FIRST_SQUALL,
  isDateKey,
  msUntilNextSquall,
  squallNumber,
  utcDateKey,
} from './date';
export {
  addResult,
  createDailySave,
  createGlassTrack,
  type DailyDay,
  type DailyRecord,
  type DailyResult,
  type DailySave,
  dailyResult,
  emptyRecord,
  type GlassTrack,
  isBetter,
  readRecord,
  recordResult,
  type Streaks,
  streaks,
} from './record';
export {
  DAILY_GLASS,
  DAILY_SKIPS_REGION,
  type DailySetup,
  dailyMapId,
  dailyMapPool,
  dailySetup,
} from './setup';
export {
  type CopyEnv,
  type CopyOutcome,
  copyText,
  glassRow,
  outcomeWords,
  SHARE_LEGEND,
  SHARE_MAX,
  shareLegend,
  shareText,
  turnRow,
} from './share';
export {
  DAILY_EVENT,
  type DailyEmit,
  type DailyPayload,
  dailyPayload,
  reportDaily,
} from './stormwatch';
