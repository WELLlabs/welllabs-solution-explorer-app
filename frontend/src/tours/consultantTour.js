/**
 * Consultant tour — 7 steps on the dashboard map.
 * Story: understand what exists → find where it floods → pick a hotspot →
 * open a project → use the design tools → register your own project.
 *
 * Steps reuse the funder tour's map setups through `setup`
 * (see handleTourStepChange in DataLayersView).
 */

const CONSULTANT_TOUR_STEPS = [
  // 1. Existing interventions
  {
    id: "consultant-existing",
    setup: "whats-happening",
    targets: ["whats-happening-row"],
    placement: "right",
    title: "Do you want to see what has already been built in the city?",
    body: [
      {
        text: "Existing Interventions shows the lakes, parks and other sites that already have blue-green work.",
      },
      {
        text: "Check here first so your designs build on what is there instead of repeating it.",
      },
    ],
  },

  // 2. Flood risk
  {
    id: "consultant-flood-risk",
    setup: "water-risks",
    targets: ["flood-risk-row"],
    placement: "right",
    title: "Do you want to find out which areas flood the most?",
    body: [
      {
        text: "The Flood Risk Map colours the city by how likely each area is to flood. Red areas are where new interventions matter most.",
      },
    ],
  },

  // 3. Hotspot / watershed on the map
  {
    id: "consultant-hotspot",
    setup: "flood-hotspot-map",
    targets: ["hotspot-popup", "hotspot-map-target", "map-view"],
    placement: "right",
    title: "Do you want to design for a particular flooding hotspot?",
    body: [
      {
        text: "Click a hotspot or a watershed on the map. A panel opens with the projects in that area.",
      },
      {
        text: "From that panel you can jump straight to the Design calculator for that exact spot.",
      },
    ],
  },

  // 4. Project panel → workspace
  {
    id: "consultant-project",
    setup: "fund-projects",
    targets: ["funding-panel"],
    placement: "left",
    title: "Do you want to see the details of a project?",
    body: [
      {
        text: "This panel shows the project you picked. Click Open Project Workspace to see its assets and timelines, impact and cost.",
      },
      {
        text: "Match with Funders shows which funders could back the project.",
      },
    ],
  },

  // 5. Design calculator
  {
    id: "consultant-design-calculator",
    targets: ["consultant-design-calculator"],
    placement: "left",
    title: "Do you need to size an intervention?",
    body: [
      {
        text: "The Design calculator helps you work out the size and cost of interventions such as detention basins, rain gardens and bioswales for a site.",
      },
    ],
  },

  // 6. BGG guidelines
  {
    id: "consultant-bgg-guidelines",
    targets: ["consultant-bgg-guidelines"],
    placement: "left",
    title: "Do you want to follow the city's design standards?",
    body: [
      {
        text: "BGG guidelines explains the blue-green-grey design rules, so your designs match what the city expects.",
      },
    ],
  },

  // 7. Register a project
  {
    id: "consultant-register-project",
    targets: ["consultant-register-project"],
    placement: "left",
    title: "Do you have a project of your own to add?",
    body: [
      {
        text: "Click Register a Project to add a project you have designed or built, with its details and location.",
      },
      {
        text: "An admin reviews it. Once approved, it appears on the map where funders can find it.",
      },
    ],
  },
];

export default {
  // Bump the version to show the tour again to everyone who already finished it
  id: "consultant-map-v1",
  steps: CONSULTANT_TOUR_STEPS,
};
