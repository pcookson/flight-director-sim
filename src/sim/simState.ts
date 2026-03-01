/**
 * Simulation state type definitions.
 *
 * This file defines the complete, self-contained snapshot of a running mission.
 * `MissionState` is the single source of truth the sim engine reads from and
 * writes to each turn. Every piece of information needed to render the UI or
 * advance the sim lives here.
 *
 * Foundational ship-graph types are imported from types.ts — nothing from
 * story 1.1 is redefined here.
 */

import type { ShipGraph } from "./types";

// ---------------------------------------------------------------------------
// Enums
// ---------------------------------------------------------------------------

/**
 * The high-level phase of the mission lifecycle.
 * Drives which actions are available to the player and how the engine
 * evaluates win/loss conditions each turn.
 */
export enum MissionPhase {
  /** The mission has not yet launched. Systems are being checked and the crew
   *  is completing pre-flight procedures. The sim clock has not started. */
  PRE_LAUNCH = "PRE_LAUNCH",

  /** The mission is active. The sim clock advances each turn and crises can
   *  spawn, escalate, and be resolved. */
  IN_PROGRESS = "IN_PROGRESS",

  /** All mission objectives have been met and the crew is safe. Terminal state. */
  SUCCESS = "SUCCESS",

  /** A critical failure condition was reached (crew loss, catastrophic system
   *  failure, etc.). Terminal state. */
  FAILURE = "FAILURE",
}

/**
 * The category of an ongoing crisis event.
 * Used by the engine to determine which nodes are at risk, which crew roles
 * are best suited to respond, and how the crisis escalates over time.
 */
export enum CrisisType {
  /** One or more power distribution edges or sources have failed, leaving
   *  downstream nodes unpowered. */
  POWER_FAILURE = "POWER_FAILURE",

  /** A node is reporting falsified or garbled telemetry — ground truth and
   *  reported state have diverged significantly. */
  DATA_CORRUPTION = "DATA_CORRUPTION",

  /** The navigation system is producing incorrect trajectory data, threatening
   *  orbital stability or course accuracy. */
  NAVIGATION_FAULT = "NAVIGATION_FAULT",

  /** Life support systems are degrading; crew-critical environmental metrics
   *  (O2, CO2, pressure) are outside safe bounds. */
  LIFE_SUPPORT_FAULT = "LIFE_SUPPORT_FAULT",

  /** Physical damage to the hull or a structural subsystem has been detected,
   *  potentially affecting multiple adjacent nodes. */
  STRUCTURAL_DAMAGE = "STRUCTURAL_DAMAGE",
}

/**
 * The urgency level of a crisis or alarm.
 * Determines display priority in the UI and how quickly the engine
 * escalates consequences if the issue goes unresolved.
 */
export enum Severity {
  /** The situation is notable but not immediately dangerous.
   *  The crew has several turns to respond. */
  LOW = "LOW",

  /** The situation requires attention within a few turns or it will worsen. */
  MEDIUM = "MEDIUM",

  /** Immediate crew action is required. Consequences will compound quickly. */
  HIGH = "HIGH",

  /** The situation is life-threatening or mission-ending if not resolved this
   *  turn or next. All available resources should be redirected. */
  CRITICAL = "CRITICAL",
}

/**
 * The log entry category. Controls how an entry is displayed and filtered
 * in the mission log UI.
 */
export enum LogEntryType {
  /** An automated event triggered by the sim engine (e.g. a node changing
   *  state, a power recalculation completing). */
  SYSTEM_EVENT = "SYSTEM_EVENT",

  /** A deliberate action taken by a crew member at the flight director's
   *  direction. */
  CREW_ACTION = "CREW_ACTION",

  /** An alarm threshold was crossed and an `AlarmEvent` was raised. */
  ALARM = "ALARM",

  /** A new `ActiveCrisis` has entered the mission state. */
  CRISIS_START = "CRISIS_START",

  /** An `ActiveCrisis` was resolved before it could escalate further. */
  CRISIS_RESOLVED = "CRISIS_RESOLVED",

  /** The sim clock advanced by one turn. Used as a visual separator in the
   *  mission log. */
  TURN_ADVANCE = "TURN_ADVANCE",
}

/**
 * The functional role of a crew member aboard the ship.
 * Determines which crises and actions the crew member is best suited for.
 * Epic 4 will expand the capabilities attached to each role.
 */
export enum CrewRole {
  /** Overall mission authority. Can override any crew action and has the
   *  broadest decision-making latitude. */
  COMMANDER = "COMMANDER",

  /** Responsible for navigation, thruster control, and orbital maneuvers. */
  PILOT = "PILOT",

  /** Responsible for all ship systems: power, data, life support, and repairs. */
  ENGINEER = "ENGINEER",

  /** Monitors crew health and manages life-support-related emergencies. */
  FLIGHT_SURGEON = "FLIGHT_SURGEON",
}

/**
 * The availability status of a crew member.
 * A crew member who is BUSY or INCAPACITATED cannot be assigned new tasks.
 */
export enum CrewStatus {
  /** The crew member has no active assignment and can be tasked immediately. */
  AVAILABLE = "AVAILABLE",

  /** The crew member is currently executing an assignment and cannot take on
   *  additional tasks until it completes. */
  BUSY = "BUSY",

  /** The crew member is unable to act (injured, incapacitated, or in an EVA
   *  dead zone). They count as a loss of capacity until recovered. */
  INCAPACITATED = "INCAPACITATED",
}

// ---------------------------------------------------------------------------
// Supporting types
// ---------------------------------------------------------------------------

/**
 * Mission-level physical ground truth values that are not owned by any single
 * ship node — properties of the ship's environment and gross physical state.
 *
 * Like `StateRecord` on individual nodes, this is what the sim engine uses for
 * consequence calculations; it may not match what the crew can observe.
 *
 * All values are numbers for consistent comparison and arithmetic.
 * Examples: `orbitAltitude`, `hullTemp`, `relativeVelocity`, `hullIntegrity`.
 */
export interface PhysicalReality {
  /** Current orbital altitude in kilometres above the target body. */
  orbitAltitude: number;

  /** Hull surface temperature in degrees Celsius. */
  hullTemp: number;

  /** Ship velocity relative to the current orbital reference frame (m/s). */
  relativeVelocity: number;

  /** Structural integrity of the hull as a percentage (100 = undamaged). */
  hullIntegrity: number;

  /** Additional mission-level physical properties added as the sim expands. */
  [key: string]: number;
}

/**
 * An ongoing problem unfolding in the sim that the player must manage.
 *
 * Crises are the primary gameplay driver. They affect specific nodes, worsen
 * over time if ignored, and may escalate in severity automatically at a
 * specified turn. The `resolved` flag is set by the engine once a crew action
 * or sequence of actions neutralises the underlying fault.
 */
export interface ActiveCrisis {
  /** Stable unique identifier for this crisis instance. */
  id: string;

  /** The category of failure this crisis represents. */
  type: CrisisType;

  /** Current urgency of this crisis. May increase if `escalatesOnTurn` passes
   *  without resolution. */
  severity: Severity;

  /** Number of sim turns this crisis has been in the active state. */
  turnsActive: number;

  /** IDs of the `ShipNode`s directly involved in or affected by this crisis. */
  affectedNodeIds: string[];

  /** Whether the crisis has been fully neutralised. Resolved crises remain in
   *  the array for log/audit purposes but are excluded from active engine
   *  processing. */
  resolved: boolean;

  /** If set, the crisis severity automatically increases at the start of this
   *  turn number if it has not yet been resolved. Undefined means the crisis
   *  will not self-escalate on a fixed schedule. */
  escalatesOnTurn?: number;
}

/**
 * A threshold-triggered notification raised when a ground-truth value crosses
 * a defined limit.
 *
 * Alarms surface hidden danger to the player — they are the primary mechanism
 * by which ground truth bleeds into the reported layer. An unacknowledged alarm
 * demands player attention; an acknowledged alarm has been noted but may still
 * represent an active problem.
 */
export interface AlarmEvent {
  /** Stable unique identifier for this alarm instance. */
  id: string;

  /** The turn number on which this alarm was raised. */
  timestamp: number;

  /** Human-readable description of what threshold was crossed and why it
   *  matters (e.g. "CO2 scrubber efficiency below 40% — crew health at risk"). */
  message: string;

  /** Urgency level of this alarm, using the same scale as crisis severity. */
  severity: Severity;

  /** Whether the flight director has acknowledged this alarm in the UI.
   *  Acknowledged alarms are visually de-emphasised but not removed. */
  acknowledged: boolean;

  /** ID of the `ShipNode` most directly associated with this alarm, if any.
   *  Undefined for mission-level alarms (e.g. orbital decay warnings). */
  relatedNodeId?: string;
}

/**
 * A single immutable entry in the mission log.
 *
 * The log is append-only — entries are never edited or removed. It provides
 * a full audit trail of everything that happened during the mission, and is
 * the primary tool for post-mortems and replay features.
 */
export interface MissionLogEntry {
  /** The sim turn on which this event occurred. */
  turn: number;

  /** The category of this log entry, used for display filtering. */
  entryType: LogEntryType;

  /** Human-readable description of the event. */
  message: string;
}

/**
 * A single crew member aboard the ship.
 *
 * This is the minimal crew representation needed for Epic 1–3. Epic 4 will
 * expand this type with health metrics, skill levels, morale, and fatigue.
 */
export interface CrewMember {
  /** Stable unique identifier for this crew member. */
  id: string;

  /** The crew member's full name (e.g. `"Dr. Elena Vasquez"`). */
  name: string;

  /** The crew member's functional role aboard the ship. */
  role: CrewRole;

  /** The crew member's current availability for tasking. */
  status: CrewStatus;

  /** A brief description of what the crew member is currently doing, if BUSY.
   *  Undefined when the crew member is AVAILABLE or INCAPACITATED. */
  currentAssignment?: string;
}

// ---------------------------------------------------------------------------
// Mission State — root type
// ---------------------------------------------------------------------------

/**
 * The complete, self-contained state of a running mission at a single point
 * in time.
 *
 * This is the single source of truth for both the sim engine and the UI.
 * Every turn, the engine reads this state, computes consequences, applies
 * player and crew actions, and produces the next `MissionState`. Nothing
 * outside this type needs to be consulted to advance the sim or render
 * the full game screen.
 */
export interface MissionState {
  /** The ship's node-and-edge graph, including all system states, power
   *  topology, and data network topology. */
  ship: ShipGraph;

  /** Integer turn counter. Starts at 0 (PRE_LAUNCH) and increments once per
   *  full player turn cycle. All timestamps in the sim are measured in turns. */
  missionClock: number;

  /** The current lifecycle phase of the mission.
   *  Terminal phases (SUCCESS, FAILURE) halt clock advancement. */
  missionPhase: MissionPhase;

  /** Mission-level physical ground truth: ship and environment properties
   *  that are not owned by any single node (altitude, hull integrity, etc.).
   *  This is what the engine uses — the crew may not have full visibility. */
  physicalReality: PhysicalReality;

  /** All crises currently active or previously resolved during this mission.
   *  Active crises (resolved === false) are processed by the engine each turn. */
  activeCrises: ActiveCrisis[];

  /** All alarms raised during this mission, in chronological order.
   *  Unacknowledged alarms are highlighted in the UI until the player acts. */
  alarmEvents: AlarmEvent[];

  /** Append-only record of every event that occurred during the mission.
   *  Never mutated — new entries are appended by the engine each turn. */
  missionLog: MissionLogEntry[];

  /** All crew members aboard the ship. Order is stable and matches bunk/seat
   *  assignments; do not sort this array in the engine. */
  crewRoster: CrewMember[];

  /** The random seed string used to generate this mission's crisis schedule,
   *  node fault probabilities, and environmental variance. Stored so that a
   *  mission can be replayed deterministically from turn 0. */
  seed: string;
}
