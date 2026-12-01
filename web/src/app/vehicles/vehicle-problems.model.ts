// TypeScript mirror of the API's response DTOs in
// src/OpenGarage.Core/Complaints/VehicleProblems.cs.
// ASP.NET serializes C# PascalCase properties as camelCase JSON.

export interface VehicleProblems {
  make: string;
  model: string;
  year: number;
  /** Distinct complaints filed for this vehicle, across all components. */
  totalComplaints: number;
  /** Ordered by number of complaints, highest first. */
  problems: ProblemArea[];
}

export interface ProblemArea {
  /** NHTSA component name, e.g. "ELECTRICAL SYSTEM: 12V/24V/48V BATTERY". */
  component: string;
  complaints: number;
  crashes: number;
  fires: number;
}

export interface VehicleQuery {
  make: string;
  model: string;
  year: number;
}

/** A make or model in a picker, from GET /api/vehicles/makes or /models. */
export interface NamedCount {
  name: string;
  complaints: number;
}

/** A model year in the picker, from GET /api/vehicles/years. */
export interface YearCount {
  year: number;
  complaints: number;
}
