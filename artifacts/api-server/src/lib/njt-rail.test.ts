import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanDestination, getNjtLive, parseRailSchedule, parseRailTime, trainsBetween, type RailSchedule } from "./njt-rail";

const stop = (code: string, time: string, departed = "NO") => ({ STATION_2CHAR: code, TIME: `06-Dec-2026 ${time}`, DEPARTED: departed });
const train = (over: Record<string, unknown>) => ({
  SCHED_DEP_DATE: "06-Dec-2026 12:53:00 PM", DESTINATION: "New York -SEC &#9992", TRACK: "1", LINE: "Northeast Corrdr",
  TRAIN_ID: "7834", STATUS: "in 4 Min", SEC_LATE: "0", LINECODE: "NE", LINEABBREVIATION: "NEC", ...over,
});
// Shaped like a real getTrainSchedule reply for Edison (ED), trimmed.
const edison: RailSchedule = {
  STATION_2CHAR: "ED", STATIONNAME: "Edison",
  ITEMS: [
    train({ STOPS: [stop("NB", "12:45:45 PM", "YES"), stop("ED", "12:51:30 PM"), stop("MP", "01:02:00 PM"), stop("NP", "01:23:00 PM"), stop("NY", "01:44:00 PM")] }),
    // Southbound: Newark Penn comes before Edison, so it does not go to Newark.
    train({ TRAIN_ID: "7841", SCHED_DEP_DATE: "06-Dec-2026 01:12:30 PM", DESTINATION: "Trenton", TRACK: "4", SEC_LATE: "120",
      STOPS: [stop("NY", "12:14:00 PM", "YES"), stop("NP", "12:40:00 PM", "YES"), stop("ED", "01:12:00 PM"), stop("TR", "01:40:00 PM")] }),
    // Amtrak is left out: NJ TRANSIT tickets are not valid on it.
    train({ TRAIN_ID: "A118", LINECODE: "AM", LINEABBREVIATION: "AMTK", SCHED_DEP_DATE: "06-Dec-2026 01:20:00 PM",
      STOPS: [stop("ED", "01:20:00 PM"), stop("NP", "01:40:00 PM")] }),
    // Running late: departure stays the scheduled time, arrival includes the delay.
    train({ TRAIN_ID: "7836", SCHED_DEP_DATE: "06-Dec-2026 01:30:45 PM", SEC_LATE: "300", STATUS: " ", TRACK: " ",
      STOPS: [stop("ED", "01:30:00 PM"), stop("NP", "02:01:00 PM")] }),
  ],
};

test("RailData Eastern times are parsed, including standard and daylight time", () => {
  assert.equal(new Date(parseRailTime("06-Dec-2026 12:53:00 PM")!).toISOString(), "2026-12-06T17:53:00.000Z");
  assert.equal(new Date(parseRailTime("01-Jul-2026 12:05:30 AM")!).toISOString(), "2026-07-01T04:05:30.000Z");
  assert.equal(parseRailTime("12/6/2026 9:52:23 AM"), null);
  assert.equal(parseRailTime(undefined), null);
});

test("destinations lose the airport glyph and the Secaucus marker", () => {
  assert.equal(cleanDestination("New York -SEC &#9992"), "New York");
  assert.equal(cleanDestination("Trenton"), "Trenton");
  assert.equal(cleanDestination("Long Branch &#9992;"), "Long Branch");
});

test("only NJ TRANSIT trains that reach the second station later on the run are listed", () => {
  const now = Date.parse("2026-12-06T17:48:00Z");
  const trains = trainsBetween(edison, "ED", "NP", now, 5);
  assert.deepEqual(trains.map(t => t.trainId), ["7834", "7836"]);
  assert.deepEqual(trains[0], {
    trainId: "7834", line: "NEC", destination: "New York", track: "1", status: "in 4 Min",
    departAt: "2026-12-06T17:53:00.000Z", delayMinutes: 0, arriveAt: "2026-12-06T18:23:00.000Z",
  });
  assert.equal(trains[1]!.delayMinutes, 5);
  assert.equal(trains[1]!.arriveAt, "2026-12-06T19:06:00.000Z");
  assert.equal(trains[1]!.track, null);
  assert.equal(trains[1]!.status, null);
});

test("trains already gone are dropped and the limit is applied", () => {
  assert.deepEqual(trainsBetween(edison, "ED", "NP", Date.parse("2026-12-06T18:10:00Z"), 5).map(t => t.trainId), ["7836"]);
  assert.equal(trainsBetween(edison, "ED", "NP", Date.parse("2026-12-06T17:48:00Z"), 1).length, 1);
  assert.deepEqual(trainsBetween(edison, "ED", "TR", Date.parse("2026-12-06T17:48:00Z"), 5).map(t => t.trainId), ["7841"]);
});

test("a reply with Amtrak stops that have no station code is still read", () => {
  const board = parseRailSchedule({ STATION_2CHAR: "NP", STATIONNAME: "Newark Penn", STATIONMSGS: [], ITEMS: [
    train({ TRAIN_ID: "A145", LINECODE: "AM", LINEABBREVIATION: "AMTK",
      STOPS: [{ STATION_2CHAR: null, STATIONNAME: "Alexandria", TIME: null, DEPARTED: null }, stop("NP", "01:12:00 PM")] }),
  ] });
  assert.equal(board.ITEMS?.length, 1);
  assert.deepEqual(trainsBetween(board, "NP", "ED", Date.parse("2026-12-06T17:48:00Z")), []);
});

test("one direction or both can be shown, and only those are listed", async () => {
  // No credentials in tests, so nothing is fetched; the shape still follows the choice.
  const legs = async (which: "both" | "outbound" | "return") =>
    (await getNjtLive("ED", "NP", 3, which)).directions.map(d => `${d.from}>${d.to}`);
  assert.deepEqual(await legs("both"), ["ED>NP", "NP>ED"]);
  assert.deepEqual(await legs("outbound"), ["ED>NP"]);
  assert.deepEqual(await legs("return"), ["NP>ED"]);
});
