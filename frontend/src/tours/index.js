/**
 * Role-based tour registry.
 *
 * To add a tour for another role:
 *   1. Create src/tours/<role>Tour.js exporting { id, steps } (see funderTour.js)
 *   2. Add it to TOURS_BY_ROLE below
 *   3. Add any map setup it needs to handleTourStepChange in DataLayersView
 *
 * Roles without their own tour get DEFAULT_TOUR.
 */
import funderTour from "./funderTour";
import consultantTour from "./consultantTour";

const TOURS_BY_ROLE = {
  Funder: funderTour,
  Donor: funderTour,
  Consultant: consultantTour,
};

const DEFAULT_TOUR = funderTour;

// Before per-tour tracking, a single `hasSeenTour` flag meant "saw the funder tour"
const LEGACY_TOUR_ID = funderTour.id;

export function getTourForRole(role) {
  return TOURS_BY_ROLE[role] || DEFAULT_TOUR;
}

export function hasCompletedTour(user, tour) {
  if (!user || !tour) return false;
  if (Array.isArray(user.seenTours) && user.seenTours.includes(tour.id)) return true;
  return tour.id === LEGACY_TOUR_ID && Boolean(user.hasSeenTour);
}
