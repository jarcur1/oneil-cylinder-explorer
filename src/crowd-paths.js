import {
  RADIUS,
  GREENWAY_PLACEMENT,
  MERIDIAN_PLACEMENT,
} from "./habitat.js";
import { TRAM_STOPS } from "./tram-layout.js";

// Authored pedestrian street networks for Meridian Civic District and Greenway Commons.
// All coordinates are in WORLD cylindrical arc metres (s = theta * RADIUS) and WORLD y.
// Derived from city-streets.js, city-tower.js, meridian-market.js, library-layout.js,
// service-layout.js, village.js, farm.js, delivery-layout.js, and tram-layout.js to keep
// clear of every building, planter, bench, lamp, tram mast/gantry, and canal/water edge.

const mY = (localY) => MERIDIAN_PLACEMENT.toWorldY(localY);
const gY = (localY) => GREENWAY_PLACEMENT.toWorldY(localY);

const tramStopById = new Map(TRAM_STOPS.map((stop) => [stop.id, stop]));
const tramWorldS = (stopId, fallbackS) => {
  const stop = tramStopById.get(stopId);
  return stop ? stop.theta * RADIUS : fallbackS;
};
const tramWorldY = (stopId, fallbackY) =>
  tramStopById.get(stopId)?.y ?? fallbackY;
// Riders queue beside the boarding pad, outside its 1 m clear zone.
const STOP_QUEUE_OFFSET = 2.2;

function makeNode(id, district, s, y, kind, extra = null) {
  const isPortal = kind === "door" || kind === "stop";
  const node = {
    id,
    district,
    s,
    y,
    height: 0,
    kind,
    portal: isPortal,
  };
  if (extra) Object.assign(node, extra);
  return Object.freeze(node);
}

const RAW_NODES = [
  // =========================================================================
  // MERIDIAN CIVIC DISTRICT (world y = localY + 455; bounds s[-100,120], y[375,590])
  // =========================================================================
  // Promenade spine (s = 0; clear corridor s in [-4.0, 3.6]; routing nodes only)
  makeNode("m-prom-south", "meridian", 0, mY(-76), "path", { label: "South Promenade" }),
  makeNode("m-prom-hsouth", "meridian", 0, mY(-62), "junction"),
  makeNode("m-prom-heast", "meridian", 0, mY(-45.5), "junction"),
  makeNode("m-prom-plaza-s", "meridian", 0, tramWorldY("tram-plaza", mY(-20)), "junction"),
  makeNode("m-stop-plaza", "meridian", tramWorldS("tram-plaza", 2.7), tramWorldY("tram-plaza", mY(-20)) - STOP_QUEUE_OFFSET, "stop", {
    stopId: "tram-plaza",
    label: "Meridian Plaza Tram Stop",
  }),
  makeNode("m-plaza-s", "meridian", 0, mY(-16.5), "plaza"),
  makeNode("m-plaza-c", "meridian", 0, mY(-5), "plaza"),
  makeNode("m-plaza-n", "meridian", 0, mY(5.8), "plaza"),
  makeNode("m-prom-work", "meridian", 0, mY(10.6), "junction"),
  makeNode("m-prom-mid", "meridian", 0, mY(26), "junction"),
  makeNode("m-prom-tower", "meridian", 0, tramWorldY("tram-tower", mY(40)), "junction"),
  makeNode("m-stop-tower", "meridian", tramWorldS("tram-tower", 2.7), tramWorldY("tram-tower", mY(40)) - STOP_QUEUE_OFFSET, "stop", {
    stopId: "tram-tower",
    label: "Civic Tower Tram Stop",
  }),
  makeNode("m-prom-sky", "meridian", 0, mY(63.4), "junction"),
  makeNode("m-prom-transit", "meridian", 0, mY(98), "junction"),
  makeNode("m-prom-north", "meridian", 0, mY(122), "path", { label: "North Promenade" }),

  // Civic Plaza ring & Library forecourt
  makeNode("m-plaza-sw", "meridian", -10.5, mY(-16.5), "plaza"),
  makeNode("m-plaza-w", "meridian", -11.5, mY(-5), "plaza"),
  makeNode("m-plaza-nw", "meridian", -10.5, mY(5.8), "plaza"),
  makeNode("m-lib-court", "meridian", -15.5, mY(-20.0), "path"),
  makeNode("m-door-library", "meridian", -22.4, mY(-20.0), "door", { label: "Civic Library Portico" }),
  makeNode("m-plaza-se", "meridian", 10.5, mY(-16.5), "plaza"),
  makeNode("m-plaza-e", "meridian", 18.0, mY(-5.5), "plaza"),
  makeNode("m-plaza-ne", "meridian", 12.0, mY(5.8), "plaza"),

  // Side streets, Market Lane, Civic Tower, Skywalk Lift & Transit Terminal
  makeNode("m-door-hsouth", "meridian", -26.5, mY(-62.0), "door", { label: "Commons Residences South" }),
  makeNode("m-heast-mid", "meridian", 12.0, mY(-45.5), "path"),
  makeNode("m-market-n", "meridian", 21.0, mY(-49.0), "junction"),
  makeNode("m-door-lantern", "meridian", 35.8, mY(-49.0), "door", { label: "Lantern Court Entrance" }),
  makeNode("m-market-mid", "meridian", 21.0, mY(-64.0), "path"),
  makeNode("m-market-s", "meridian", 21.0, mY(-77.5), "path", { label: "Meridian Market South" }),
  makeNode("m-east-corner", "meridian", 23.0, mY(-5.5), "junction"),
  makeNode("m-door-exchange", "meridian", 82.0, mY(-7.0), "door", { label: "Meridian Exchange" }),
  makeNode("m-east-st", "meridian", 23.0, mY(5.8), "junction"),
  makeNode("m-tower-turn", "meridian", 48.0, mY(5.8), "junction"),
  makeNode("m-tower-plaza", "meridian", 48.0, mY(15.0), "junction"),
  makeNode("m-door-tower", "meridian", 48.0, mY(21.8), "door", { label: "Civic Tower Lobby" }),
  makeNode("m-work-mid", "meridian", -25.0, mY(10.6), "path"),
  makeNode("m-door-workshop", "meridian", -70.0, mY(9.0), "door", { label: "Civic Workshop" }),
  makeNode("m-hnorth-mid", "meridian", -25.5, mY(63.4), "path"),
  makeNode("m-door-hnorth", "meridian", -29.9, mY(63.6), "door", { label: "Residential Quad 03" }),
  makeNode("m-sky-e", "meridian", 18.0, mY(62.8), "path"),
  makeNode("m-door-skywalk", "meridian", 18.0, mY(64.5), "door", { label: "Skywalk Street Lift" }),
  makeNode("m-transit-mid", "meridian", 22.0, mY(98), "path"),
  makeNode("m-transit-plaza", "meridian", 36.0, mY(98), "junction"),
  makeNode("m-door-transit", "meridian", 43.0, mY(98), "door", { label: "Meridian Transit Terminal" }),

  // =========================================================================
  // GREENWAY COMMONS (world y = localY - 220; bounds s[-90,145], y[-512,-330])
  // =========================================================================
  // Promenade spine (s = 0; clear corridor s in [-3.4, 3.4]; routing nodes only)
  makeNode("g-prom-gate", "greenway", 0, gY(-285), "path", { label: "Greenway Gateway" }),
  makeNode("g-prom-south", "greenway", 0, gY(-272), "junction"),
  makeNode("g-prom-pre-sq", "greenway", 0, gY(-257.5), "junction"),
  makeNode("g-prom-tram-mkt", "greenway", 0, tramWorldY("tram-market", gY(-250)), "junction"),
  makeNode("g-stop-market", "greenway", tramWorldS("tram-market", 2.7), tramWorldY("tram-market", gY(-250)) - STOP_QUEUE_OFFSET, "stop", {
    stopId: "tram-market",
    label: "Market Square Tram Stop",
  }),
  makeNode("g-sq-east-lane", "greenway", 0, gY(-245.8), "junction"),
  makeNode("g-sq-s", "greenway", 0, gY(-236), "plaza"),
  makeNode("g-sq-c", "greenway", 0, gY(-230), "plaza"),
  makeNode("g-sq-n", "greenway", 0, gY(-223), "plaza"),
  makeNode("g-prom-tram-gh", "greenway", 0, tramWorldY("tram-glasshouse", gY(-214)), "junction"),
  makeNode("g-stop-glasshouse", "greenway", tramWorldS("tram-glasshouse", 2.7), tramWorldY("tram-glasshouse", gY(-214)) - STOP_QUEUE_OFFSET, "stop", {
    stopId: "tram-glasshouse",
    label: "Glasshouse 01 Tram Stop",
  }),
  makeNode("g-prom-archives", "greenway", 0, gY(-206.5), "junction"),
  makeNode("g-prom-ceramics", "greenway", 0, gY(-189), "junction"),
  makeNode("g-prom-cross", "greenway", 0, gY(-174), "junction"),
  makeNode("g-prom-cider", "greenway", 0, gY(-151), "junction"),
  makeNode("g-prom-honey", "greenway", 0, gY(-145), "junction"),
  makeNode("g-prom-workshop", "greenway", 0, gY(-134.8), "junction"),
  makeNode("g-prom-north", "greenway", 0, gY(-124), "path", { label: "North Promenade Trail" }),

  // Market Square perimeter loop
  makeNode("g-sq-sw", "greenway", -8.5, gY(-236), "plaza"),
  makeNode("g-sq-nw", "greenway", -8.5, gY(-223), "plaza"),
  makeNode("g-sq-ne", "greenway", 8.5, gY(-223), "plaza"),
  makeNode("g-sq-se", "greenway", 8.5, gY(-236), "plaza"),

  // Village doors (leaf portals aligned 0.80m outside actual village.js entrances)
  makeNode("g-door-bakery", "greenway", -6.2, gY(-272.0), "door", { label: "Spindle Bakery & Cafe" }),
  makeNode("g-door-provisioner", "greenway", 8.2, gY(-272.0), "door", { label: "Outpost Provisioner" }),
  makeNode("g-door-apothecary", "greenway", -6.95, gY(-257.0), "door", { label: "Apothecary & Herbalist" }),
  makeNode("g-door-seedshop", "greenway", 8.45, gY(-257.9), "door", { label: "Seed & Tea Merchant" }),
  makeNode("g-tavern-approach", "greenway", -8.5, gY(-214.0), "path"),
  makeNode("g-door-tavern", "greenway", -13.0, gY(-210.3), "door", { label: "Meridian Tavern" }),
  makeNode("g-door-archives", "greenway", 8.45, gY(-205.0), "door", { label: "Botanical Archives" }),
  makeNode("g-door-ceramics", "greenway", -8.45, gY(-189.0), "door", { label: "Ceramics Studio" }),
  makeNode("g-door-cider", "greenway", -8.7, gY(-151.0), "door", { label: "Cider Press & Store" }),
  makeNode("g-door-honey", "greenway", 9.45, gY(-145.0), "door", { label: "Meadow Honey House" }),
  makeNode("g-door-workshop", "greenway", -9.45, gY(-132.4), "door", { label: "Horticultural Workshop" }),

  // Orchard crosslane & Overlook approach
  makeNode("g-orchard-mid", "greenway", -28.0, gY(-174), "path"),
  makeNode("g-orchard-turn", "greenway", -58.0, gY(-174), "junction"),
  makeNode("g-overlook-base", "greenway", -58.0, gY(-165), "path"),

  // Glasshouse 01 aisle (open see-through passage, routing nodes only) & Canal Bank Footpath
  makeNode("g-gh-south-jct", "greenway", 64.0, gY(-245.8), "junction"),
  makeNode("g-gh-south-door", "greenway", 64.0, gY(-232.0), "path", { label: "Glasshouse 01 South Arch" }),
  makeNode("g-gh-center", "greenway", 64.0, gY(-214.0), "plaza"),
  makeNode("g-gh-north-door", "greenway", 64.0, gY(-196.0), "path", { label: "Glasshouse 01 North Arch" }),
  makeNode("g-gh-north-jct", "greenway", 64.0, gY(-174.0), "junction"),
  makeNode("g-canal-south", "greenway", 106.2, gY(-245.8), "junction"),
  makeNode("g-canal-mid", "greenway", 106.2, gY(-210.0), "path"),
  makeNode("g-canal-north", "greenway", 106.2, gY(-174.0), "junction"),
];

export const nodes = Object.freeze(RAW_NODES);
export const portals = Object.freeze(RAW_NODES.filter((node) => node.portal));
export const routingNodes = Object.freeze(RAW_NODES.filter((node) => !node.portal));

const nodeMap = new Map(nodes.map((node) => [node.id, node]));

function makeEdge(id, fromId, toId, width, kind) {
  const from = nodeMap.get(fromId);
  const to = nodeMap.get(toId);
  if (!from || !to) {
    throw new Error(`Invalid crowd edge ${id}: missing node ${fromId} or ${toId}`);
  }
  if (from.district !== to.district) {
    throw new Error(`Cross-district crowd edge ${id} is not permitted`);
  }
  const length = Math.hypot(to.s - from.s, to.y - from.y);
  return Object.freeze({
    id,
    district: from.district,
    from: fromId,
    to: toId,
    width,
    kind,
    length,
  });
}

const RAW_EDGES = [
  // =========================================================================
  // MERIDIAN EDGES
  // =========================================================================
  // Promenade spine
  makeEdge("me-prom-01", "m-prom-south", "m-prom-hsouth", 6.0, "promenade"),
  makeEdge("me-prom-02", "m-prom-hsouth", "m-prom-heast", 6.0, "promenade"),
  makeEdge("me-prom-03", "m-prom-heast", "m-prom-plaza-s", 6.0, "promenade"),
  makeEdge("me-prom-04", "m-prom-plaza-s", "m-plaza-s", 6.0, "promenade"),
  makeEdge("me-prom-05", "m-plaza-s", "m-plaza-c", 6.0, "plaza"),
  makeEdge("me-prom-06", "m-plaza-c", "m-plaza-n", 6.0, "plaza"),
  makeEdge("me-prom-07", "m-plaza-n", "m-prom-work", 6.0, "promenade"),
  makeEdge("me-prom-08", "m-prom-work", "m-prom-mid", 6.0, "promenade"),
  makeEdge("me-prom-09", "m-prom-mid", "m-prom-tower", 6.0, "promenade"),
  makeEdge("me-prom-10", "m-prom-tower", "m-prom-sky", 6.0, "promenade"),
  makeEdge("me-prom-11", "m-prom-sky", "m-prom-transit", 6.0, "promenade"),
  makeEdge("me-prom-12", "m-prom-transit", "m-prom-north", 6.0, "promenade"),

  // Tram stop spurs
  makeEdge("me-stop-plaza", "m-prom-plaza-s", "m-stop-plaza", 2.4, "access"),
  makeEdge("me-stop-tower", "m-prom-tower", "m-stop-tower", 2.4, "access"),

  // Plaza west loop & Library approach
  makeEdge("me-plaza-sw1", "m-plaza-s", "m-plaza-sw", 4.5, "plaza"),
  makeEdge("me-plaza-sw2", "m-plaza-sw", "m-plaza-w", 4.5, "plaza"),
  makeEdge("me-plaza-nw1", "m-plaza-w", "m-plaza-nw", 4.5, "plaza"),
  makeEdge("me-plaza-nw2", "m-plaza-nw", "m-plaza-n", 4.5, "plaza"),
  makeEdge("me-lib-1", "m-plaza-sw", "m-lib-court", 3.0, "access"),
  makeEdge("me-lib-2", "m-lib-court", "m-door-library", 3.0, "access"),

  // Plaza east loop & Civic Tower / Exchange
  makeEdge("me-plaza-se1", "m-plaza-s", "m-plaza-se", 4.5, "plaza"),
  makeEdge("me-plaza-se2", "m-plaza-se", "m-plaza-e", 3.2, "plaza"),
  makeEdge("me-plaza-e2", "m-plaza-e", "m-east-corner", 4.0, "street"),
  makeEdge("me-east-link", "m-east-corner", "m-east-st", 4.0, "street"),
  makeEdge("me-plaza-ne1", "m-plaza-n", "m-plaza-ne", 2.8, "plaza"),
  makeEdge("me-plaza-ne2", "m-plaza-ne", "m-east-st", 2.8, "street"),
  makeEdge("me-east-tower1", "m-east-st", "m-tower-turn", 4.5, "street"),
  makeEdge("me-east-tower2", "m-tower-turn", "m-tower-plaza", 4.5, "street"),
  makeEdge("me-east-tower3", "m-tower-plaza", "m-door-tower", 4.5, "access"),
  makeEdge("me-exchange", "m-east-corner", "m-door-exchange", 4.5, "street"),

  // Side streets & Meridian Market Lane
  makeEdge("me-hsouth", "m-prom-hsouth", "m-door-hsouth", 4.0, "street"),
  makeEdge("me-heast-1", "m-prom-heast", "m-heast-mid", 4.0, "street"),
  makeEdge("me-heast-2", "m-heast-mid", "m-market-n", 4.0, "street"),
  makeEdge("me-lantern", "m-market-n", "m-door-lantern", 4.0, "street"),
  makeEdge("me-market-1", "m-market-n", "m-market-mid", 3.2, "lane"),
  makeEdge("me-market-2", "m-market-mid", "m-market-s", 3.2, "lane"),
  makeEdge("me-work-1", "m-prom-work", "m-work-mid", 3.6, "street"),
  makeEdge("me-work-2", "m-work-mid", "m-door-workshop", 4.0, "street"),
  makeEdge("me-hnorth-1", "m-prom-sky", "m-hnorth-mid", 2.4, "street"),
  makeEdge("me-hnorth-2", "m-hnorth-mid", "m-door-hnorth", 2.0, "access"),
  makeEdge("me-sky-1", "m-prom-sky", "m-sky-e", 2.2, "street"),
  makeEdge("me-sky-2", "m-sky-e", "m-door-skywalk", 1.8, "access"),
  makeEdge("me-transit-1", "m-prom-transit", "m-transit-mid", 5.0, "street"),
  makeEdge("me-transit-2", "m-transit-mid", "m-transit-plaza", 5.0, "street"),
  makeEdge("me-transit-3", "m-transit-plaza", "m-door-transit", 5.0, "access"),

  // =========================================================================
  // GREENWAY EDGES
  // =========================================================================
  // Promenade spine
  makeEdge("ge-prom-01", "g-prom-gate", "g-prom-south", 5.4, "promenade"),
  makeEdge("ge-prom-02", "g-prom-south", "g-prom-pre-sq", 5.4, "promenade"),
  makeEdge("ge-prom-03", "g-prom-pre-sq", "g-prom-tram-mkt", 5.4, "promenade"),
  makeEdge("ge-prom-04", "g-prom-tram-mkt", "g-sq-east-lane", 5.4, "promenade"),
  makeEdge("ge-prom-05", "g-sq-east-lane", "g-sq-s", 5.4, "promenade"),
  makeEdge("ge-prom-06", "g-sq-s", "g-sq-c", 6.0, "plaza"),
  makeEdge("ge-prom-07", "g-sq-c", "g-sq-n", 6.0, "plaza"),
  makeEdge("ge-prom-08", "g-sq-n", "g-prom-tram-gh", 5.4, "promenade"),
  makeEdge("ge-prom-09", "g-prom-tram-gh", "g-prom-archives", 5.4, "promenade"),
  makeEdge("ge-prom-10", "g-prom-archives", "g-prom-ceramics", 5.4, "promenade"),
  makeEdge("ge-prom-11", "g-prom-ceramics", "g-prom-cross", 5.4, "promenade"),
  makeEdge("ge-prom-12", "g-prom-cross", "g-prom-cider", 5.4, "promenade"),
  makeEdge("ge-prom-13", "g-prom-cider", "g-prom-honey", 5.4, "promenade"),
  makeEdge("ge-prom-14", "g-prom-honey", "g-prom-workshop", 5.4, "promenade"),
  makeEdge("ge-prom-15", "g-prom-workshop", "g-prom-north", 5.4, "promenade"),

  // Tram stop spurs
  makeEdge("ge-stop-mkt", "g-prom-tram-mkt", "g-stop-market", 2.4, "access"),
  makeEdge("ge-stop-gh", "g-prom-tram-gh", "g-stop-glasshouse", 2.4, "access"),

  // Market Square loop
  makeEdge("ge-sq-sw1", "g-sq-s", "g-sq-sw", 4.5, "plaza"),
  makeEdge("ge-sq-w", "g-sq-sw", "g-sq-nw", 4.5, "plaza"),
  makeEdge("ge-sq-nw1", "g-sq-nw", "g-sq-n", 4.5, "plaza"),
  makeEdge("ge-sq-ne1", "g-sq-n", "g-sq-ne", 4.5, "plaza"),
  makeEdge("ge-sq-e", "g-sq-ne", "g-sq-se", 4.5, "plaza"),
  makeEdge("ge-sq-se1", "g-sq-se", "g-sq-s", 4.5, "plaza"),

  // Village doors
  makeEdge("ge-door-bakery", "g-prom-south", "g-door-bakery", 2.6, "access"),
  makeEdge("ge-door-prov", "g-prom-south", "g-door-provisioner", 2.6, "access"),
  makeEdge("ge-door-apoth", "g-prom-pre-sq", "g-door-apothecary", 2.6, "access"),
  makeEdge("ge-door-seed", "g-prom-pre-sq", "g-door-seedshop", 2.6, "access"),
  makeEdge("ge-tavern-1", "g-prom-tram-gh", "g-tavern-approach", 3.6, "lane"),
  makeEdge("ge-tavern-2", "g-tavern-approach", "g-door-tavern", 2.8, "access"),
  makeEdge("ge-door-arch", "g-prom-archives", "g-door-archives", 2.6, "access"),
  makeEdge("ge-door-ceram", "g-prom-ceramics", "g-door-ceramics", 2.6, "access"),
  makeEdge("ge-door-cider", "g-prom-cider", "g-door-cider", 2.6, "access"),
  makeEdge("ge-door-honey", "g-prom-honey", "g-door-honey", 2.6, "access"),
  makeEdge("ge-door-work", "g-prom-workshop", "g-door-workshop", 2.6, "access"),

  // Orchard crosslane & Overlook approach
  makeEdge("ge-orch-1", "g-prom-cross", "g-orchard-mid", 4.4, "lane"),
  makeEdge("ge-orch-2", "g-orchard-mid", "g-orchard-turn", 4.4, "lane"),
  makeEdge("ge-orch-3", "g-orchard-turn", "g-overlook-base", 4.0, "lane"),

  // Farm East Service Lane, Glasshouse 01 central aisle, North Crosslane, Canal Footpath
  makeEdge("ge-east-1", "g-sq-east-lane", "g-gh-south-jct", 4.2, "lane"),
  makeEdge("ge-east-2", "g-gh-south-jct", "g-canal-south", 4.0, "lane"),
  makeEdge("ge-gh-1", "g-gh-south-jct", "g-gh-south-door", 3.6, "lane"),
  makeEdge("ge-gh-2", "g-gh-south-door", "g-gh-center", 3.2, "lane"),
  makeEdge("ge-gh-3", "g-gh-center", "g-gh-north-door", 3.2, "lane"),
  makeEdge("ge-gh-4", "g-gh-north-door", "g-gh-north-jct", 3.6, "lane"),
  makeEdge("ge-ncross-1", "g-prom-cross", "g-gh-north-jct", 4.4, "lane"),
  makeEdge("ge-ncross-2", "g-gh-north-jct", "g-canal-north", 4.0, "lane"),
  makeEdge("ge-canal-1", "g-canal-south", "g-canal-mid", 2.0, "jog"),
  makeEdge("ge-canal-2", "g-canal-mid", "g-canal-north", 2.0, "jog"),
];

export const edges = Object.freeze(RAW_EDGES);

function makeSpot(id, district, kind, s, y, heading, nodeId, extra = null) {
  const node = nodeMap.get(nodeId);
  if (!node || node.district !== district) {
    throw new Error(`Invalid crowd spot ${id}: invalid nodeId ${nodeId}`);
  }
  const spot = {
    id,
    district,
    kind,
    s,
    y,
    height: 0,
    heading,
    nodeId,
  };
  if (extra) Object.assign(spot, extra);
  return Object.freeze(spot);
}

const RAW_SPOTS = [
  // =========================================================================
  // MERIDIAN BENCH SPOTS (0.50m in front of bench center; bench backrest on +Y)
  // =========================================================================
  makeSpot("m-bench-prom-sw1", "meridian", "bench", -6.8, mY(-64.5), Math.PI, "m-prom-hsouth", {
    benchCenterS: -6.8,
    benchCenterY: mY(-64),
  }),
  makeSpot("m-bench-prom-se1", "meridian", "bench", 6.8, mY(-42.5), Math.PI, "m-prom-heast", {
    benchCenterS: 6.8,
    benchCenterY: mY(-42),
  }),
  makeSpot("m-bench-prom-sw2", "meridian", "bench", -6.8, mY(-26.5), Math.PI, "m-prom-plaza-s", {
    benchCenterS: -6.8,
    benchCenterY: mY(-26),
  }),
  makeSpot("m-bench-plaza-sw", "meridian", "bench", -15.0, mY(-14.5), Math.PI, "m-plaza-sw", {
    benchCenterS: -15.0,
    benchCenterY: mY(-14),
  }),
  makeSpot("m-bench-plaza-nw", "meridian", "bench", -15.0, mY(3.5), Math.PI, "m-plaza-nw", {
    benchCenterS: -15.0,
    benchCenterY: mY(4),
  }),
  makeSpot("m-bench-plaza-se", "meridian", "bench", 15.0, mY(-14.5), Math.PI, "m-plaza-se", {
    benchCenterS: 15.0,
    benchCenterY: mY(-14),
  }),
  makeSpot("m-bench-plaza-ne", "meridian", "bench", 15.0, mY(3.5), Math.PI, "m-plaza-ne", {
    benchCenterS: 15.0,
    benchCenterY: mY(4),
  }),
  makeSpot("m-bench-prom-ne2", "meridian", "bench", 6.8, mY(77.5), Math.PI, "m-prom-sky", {
    benchCenterS: 6.8,
    benchCenterY: mY(78),
  }),
  makeSpot("m-bench-prom-nw1", "meridian", "bench", -6.8, mY(45.5), Math.PI, "m-prom-tower", {
    benchCenterS: -6.8,
    benchCenterY: mY(46),
  }),
  makeSpot("m-bench-prom-ne1", "meridian", "bench", 6.8, mY(45.5), Math.PI, "m-prom-tower", {
    benchCenterS: 6.8,
    benchCenterY: mY(46),
  }),
  makeSpot("m-bench-prom-nw2", "meridian", "bench", -6.8, mY(77.5), Math.PI, "m-prom-sky", {
    benchCenterS: -6.8,
    benchCenterY: mY(78),
  }),
  makeSpot("m-bench-transit-s", "meridian", "bench", 35.0, mY(91.5), Math.PI, "m-transit-mid", {
    benchCenterS: 35.0,
    benchCenterY: mY(92),
  }),

  // MERIDIAN CHAT SPOTS
  makeSpot("m-chat-plaza-w", "meridian", "chat", -6.5, mY(-11.5), 0, "m-plaza-sw", { capacity: 3 }),
  makeSpot("m-chat-plaza-ne", "meridian", "chat", 6.5, mY(2.0), Math.PI, "m-plaza-n", { capacity: 3 }),
  makeSpot("m-chat-market-cafe", "meridian", "chat", 22.0, mY(-58.0), Math.PI / 2, "m-market-mid", { capacity: 2 }),
  makeSpot("m-chat-market-produce", "meridian", "chat", 22.0, mY(-75.0), Math.PI / 2, "m-market-s", { capacity: 2 }),
  makeSpot("m-chat-tower", "meridian", "chat", 46.2, mY(14.5), 0, "m-tower-plaza", { capacity: 2 }),
  makeSpot("m-chat-transit", "meridian", "chat", 36.0, mY(98.5), Math.PI / 2, "m-transit-plaza", { capacity: 3 }),

  // MERIDIAN TRAM WAITING SPOTS
  makeSpot("m-tram-plaza-1", "meridian", "tram", tramWorldS("tram-plaza", 2.7), tramWorldY("tram-plaza", mY(-20)) - STOP_QUEUE_OFFSET + 0.5, Math.PI / 2, "m-stop-plaza", {
    stopId: "tram-plaza",
  }),
  makeSpot("m-tram-plaza-2", "meridian", "tram", tramWorldS("tram-plaza", 2.7), tramWorldY("tram-plaza", mY(-20)) - STOP_QUEUE_OFFSET - 0.5, Math.PI / 2, "m-stop-plaza", {
    stopId: "tram-plaza",
  }),
  makeSpot("m-tram-tower-1", "meridian", "tram", tramWorldS("tram-tower", 2.7), tramWorldY("tram-tower", mY(40)) - STOP_QUEUE_OFFSET + 0.5, Math.PI / 2, "m-stop-tower", {
    stopId: "tram-tower",
  }),
  makeSpot("m-tram-tower-2", "meridian", "tram", tramWorldS("tram-tower", 2.7), tramWorldY("tram-tower", mY(40)) - STOP_QUEUE_OFFSET - 0.5, Math.PI / 2, "m-stop-tower", {
    stopId: "tram-tower",
  }),

  // =========================================================================
  // GREENWAY BENCH SPOTS (0.50m on open square-facing side of bench center)
  // =========================================================================
  makeSpot("g-bench-sq-w", "greenway", "bench", -12.5, gY(-230.5), 0, "g-sq-sw", {
    benchCenterS: -12.5,
    benchCenterY: gY(-231.0),
  }),
  makeSpot("g-bench-sq-nw", "greenway", "bench", -5.8, gY(-219.0), Math.PI, "g-sq-nw", {
    benchCenterS: -5.8,
    benchCenterY: gY(-218.5),
  }),
  makeSpot("g-bench-sq-ne", "greenway", "bench", 5.8, gY(-219.0), Math.PI, "g-sq-ne", {
    benchCenterS: 5.8,
    benchCenterY: gY(-218.5),
  }),
  makeSpot("g-bench-sq-e", "greenway", "bench", 12.5, gY(-226.5), Math.PI, "g-sq-se", {
    benchCenterS: 12.5,
    benchCenterY: gY(-226.0),
  }),

  // GREENWAY CHAT SPOTS
  makeSpot("g-chat-sq-sw", "greenway", "chat", -6.0, gY(-232.0), Math.PI / 2, "g-sq-sw", { capacity: 3 }),
  makeSpot("g-chat-sq-ne", "greenway", "chat", 6.0, gY(-227.0), -Math.PI / 2, "g-sq-ne", { capacity: 2 }),
  makeSpot("g-chat-gh", "greenway", "chat", 64.0, gY(-214.0), 0, "g-gh-center", { capacity: 2 }),
  makeSpot("g-chat-bakery", "greenway", "chat", -4.2, gY(-270.0), Math.PI / 2, "g-prom-south", { capacity: 2 }),

  // GREENWAY TRAM WAITING SPOTS
  makeSpot("g-tram-mkt-1", "greenway", "tram", tramWorldS("tram-market", 2.7), tramWorldY("tram-market", gY(-250)) - STOP_QUEUE_OFFSET + 0.5, Math.PI / 2, "g-stop-market", {
    stopId: "tram-market",
  }),
  makeSpot("g-tram-mkt-2", "greenway", "tram", tramWorldS("tram-market", 2.7), tramWorldY("tram-market", gY(-250)) - STOP_QUEUE_OFFSET - 0.5, Math.PI / 2, "g-stop-market", {
    stopId: "tram-market",
  }),
  makeSpot("g-tram-gh-1", "greenway", "tram", tramWorldS("tram-glasshouse", 2.7), tramWorldY("tram-glasshouse", gY(-214)) - STOP_QUEUE_OFFSET + 0.5, Math.PI / 2, "g-stop-glasshouse", {
    stopId: "tram-glasshouse",
  }),
  makeSpot("g-tram-gh-2", "greenway", "tram", tramWorldS("tram-glasshouse", 2.7), tramWorldY("tram-glasshouse", gY(-214)) - STOP_QUEUE_OFFSET - 0.5, Math.PI / 2, "g-stop-glasshouse", {
    stopId: "tram-glasshouse",
  }),
];

export const spots = Object.freeze(RAW_SPOTS);

// Dedicated continuous closed jogging circuits per district (every consecutive pair is an authored edge)
export const JOG_LOOPS = Object.freeze({
  meridian: Object.freeze([
    "m-plaza-s",
    "m-plaza-sw",
    "m-plaza-w",
    "m-plaza-nw",
    "m-plaza-n",
    "m-plaza-ne",
    "m-east-st",
    "m-east-corner",
    "m-plaza-e",
    "m-plaza-se",
  ]),
  greenway: Object.freeze([
    "g-sq-east-lane",
    "g-gh-south-jct",
    "g-canal-south",
    "g-canal-mid",
    "g-canal-north",
    "g-gh-north-jct",
    "g-prom-cross",
    "g-prom-ceramics",
    "g-prom-archives",
    "g-prom-tram-gh",
    "g-sq-n",
    "g-sq-c",
    "g-sq-s",
  ]),
});

export const CROWD_WORLD_RADIUS = RADIUS;

export function getNodeById(id) {
  return nodeMap.get(id) ?? null;
}
