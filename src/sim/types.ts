/**
 * Core type definitions for the ship graph data model.
 *
 * The ship is modeled as a directed graph of interconnected systems (nodes)
 * connected by two distinct edge types: power edges and data edges.
 * No logic lives here — only the shapes of the sim's data.
 */

// ---------------------------------------------------------------------------
// Enums
// ---------------------------------------------------------------------------

/**
 * The functional role of a node within the ship.
 * Determines how the sim engine treats this system during crisis resolution.
 */
export enum NodeRole {
  /** The primary command-and-control computer. Data connectivity is measured
   *  relative to this node — all other nodes are "data connected" only if
   *  there is an active data path back to the central computer. */
  CENTRAL_COMPUTER = "CENTRAL_COMPUTER",

  /** Generates electrical power for the rest of the ship (e.g. reactor, solar
   *  arrays). Power edges originate from nodes with this role. */
  POWER_SOURCE = "POWER_SOURCE",

  /** Handles positional awareness, trajectory planning, and attitude control
   *  calculations. */
  NAVIGATION = "NAVIGATION",

  /** Provides thrust for orbital maneuvers and course corrections. */
  THRUSTER = "THRUSTER",

  /** Maintains crew-critical environmental systems: oxygen, CO2 scrubbing,
   *  pressure regulation, and thermal control. */
  LIFE_SUPPORT = "LIFE_SUPPORT",

  /** Manages radio and laser communications with ground control and other
   *  vessels. */
  COMMS = "COMMS",

  /** Collects telemetry and environmental readings (radar, LIDAR, spectrometers,
   *  etc.). Sensor nodes feed data into the reportedState of other nodes. */
  SENSOR = "SENSOR",

  /** Runs experiments unrelated to ship operation (e.g. materials science,
   *  biology). Lowest operational priority during a crisis. */
  SCIENCE = "SCIENCE",
}

/**
 * The operational health state of a node at a given moment in the sim.
 * States are ordered from fully healthy to fully offline.
 */
export enum NodeState {
  /** The system is functioning within all normal parameters. */
  NOMINAL = "NOMINAL",

  /** The system is operational but running outside ideal parameters.
   *  Performance may be reduced; monitoring is recommended. */
  DEGRADED = "DEGRADED",

  /** The system has experienced a failure. It may be producing incorrect
   *  output or consuming power without producing useful work. */
  FAULTY = "FAULTY",

  /** The system is not operational and is drawing no power.
   *  Can be restarted if power and data connectivity are restored. */
  OFFLINE = "OFFLINE",

  /** The system has been intentionally routed around by the crew or flight
   *  director. It is excluded from normal power and data flow calculations
   *  without being considered failed. */
  BYPASSED = "BYPASSED",
}

// ---------------------------------------------------------------------------
// Nodes
// ---------------------------------------------------------------------------

/**
 * A free-form key/value record representing physical sensor readings or
 * computed metrics for a node (e.g. `{ oxygenLevel: 94.2, pressure: 1.01 }`).
 * Values are always numbers to keep comparisons and math simple.
 */
export type StateRecord = Record<string, number>;

/**
 * A single ship system — one node in the ship graph.
 *
 * Nodes have two parallel views of their state:
 *  - `groundTruth`: what is physically happening inside the system.
 *  - `reportedState`: what the system is broadcasting up the data network.
 *
 * When a node is FAULTY or data-disconnected, these two views can diverge,
 * creating the information asymmetry that drives gameplay.
 */
export interface ShipNode {
  /** Stable unique identifier for this node (e.g. `"nav-computer-01"`). */
  id: string;

  /** Human-readable display name shown in the UI (e.g. `"Navigation Computer"`). */
  name: string;

  /** The functional category of this system. Drives sim-engine behavior. */
  role: NodeRole;

  /** Current operational health of this system. */
  state: NodeState;

  /** Electrical power consumed by this node in nominal operation (arbitrary
   *  units consistent across the whole ship graph). A value of `0` means
   *  the node is passively powered (e.g. a simple relay). */
  powerDraw: number;

  /** The actual physical state of this system, as would be measured by a
   *  perfectly accurate external instrument. This is the ground truth the
   *  sim engine uses for consequence calculations. */
  groundTruth: StateRecord;

  /** The state this node is currently reporting to the central computer via
   *  the data network. May differ from `groundTruth` when the node is FAULTY,
   *  BYPASSED, or data-isolated — creating hidden information for the player
   *  to investigate. */
  reportedState: StateRecord;

  /** Whether this node is currently receiving sufficient electrical power via
   *  an active power edge chain. Stored directly on the node for convenient
   *  access; recomputed by the engine each turn. */
  isPowered: boolean;

  /** Whether the central computer can currently reach this node via an
   *  unbroken chain of active data edges. A data-disconnected node's
   *  `reportedState` is stale and should be treated as untrustworthy.
   *  Stored directly on the node for convenient access; recomputed each turn. */
  isDataConnected: boolean;
}

// ---------------------------------------------------------------------------
// Edges
// ---------------------------------------------------------------------------

/**
 * Shared base for all edge types. An edge connects two nodes by their IDs
 * and can be severed (set `isActive = false`) to model physical damage,
 * crew intervention, or automatic fault isolation.
 */
interface BaseEdge {
  /** Stable unique identifier for this edge (e.g. `"power-reactor-nav-01"`). */
  id: string;

  /** ID of the node this edge originates from. */
  sourceId: string;

  /** ID of the node this edge terminates at. */
  targetId: string;

  /** Whether this edge is currently carrying its signal (power or data).
   *  A severed edge (`false`) is ignored by all graph traversal algorithms. */
  isActive: boolean;
}

/**
 * A power distribution connection between two nodes.
 *
 * Power edges form a directed graph from POWER_SOURCE nodes outward.
 * A node is considered powered if at least one active power path leads
 * back to a functioning power source.
 */
export interface PowerEdge extends BaseEdge {
  // Reserved for power-specific fields (e.g. capacity, current load).
}

/**
 * A data/telemetry connection between two nodes.
 *
 * Data edges form the network over which nodes report their state to the
 * central computer. A node is data-connected if at least one active data
 * path leads back to the CENTRAL_COMPUTER node.
 */
export interface DataEdge extends BaseEdge {
  // Reserved for data-specific fields (e.g. bandwidth, protocol type).
}

// ---------------------------------------------------------------------------
// Ship Graph
// ---------------------------------------------------------------------------

/**
 * The complete structural model of the ship at a point in time.
 *
 * This is the root data structure passed through the sim engine each turn.
 * Nodes, power edges, and data edges are kept in separate arrays to allow
 * independent traversal of each graph layer.
 */
export interface ShipGraph {
  /** All system nodes aboard the ship. */
  nodes: ShipNode[];

  /** All power distribution connections between nodes. */
  powerEdges: PowerEdge[];

  /** All data/telemetry connections between nodes. */
  dataEdges: DataEdge[];
}

// ---------------------------------------------------------------------------
// Label mapping
// ---------------------------------------------------------------------------

/**
 * Human-readable display labels for each `NodeRole`.
 * Use this for UI rendering and log messages instead of the raw enum value.
 */
export const NODE_ROLE_LABELS: Record<NodeRole, string> = {
  [NodeRole.CENTRAL_COMPUTER]: "Central Computer",
  [NodeRole.POWER_SOURCE]: "Power Source",
  [NodeRole.NAVIGATION]: "Navigation",
  [NodeRole.THRUSTER]: "Thruster",
  [NodeRole.LIFE_SUPPORT]: "Life Support",
  [NodeRole.COMMS]: "Communications",
  [NodeRole.SENSOR]: "Sensor",
  [NodeRole.SCIENCE]: "Science",
};
