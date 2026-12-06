"use strict";

/**
 * Starter copy for a new client site.
 * No licenses, prices, reviews, years in business, or 24/7 claims.
 */
const HOURS = [
  { days: "Monday–Friday", time: "8:00 am – 5:00 pm" },
  { days: "Saturday", time: "By appointment" },
  { days: "Sunday", time: "Closed" },
];

const SEEDS = {
  "auto-detailing": {
    headline: "A clean car that still looks that way next week.",
    subhead: "Interior cleaning, paint care, and protection. Ask what the finish actually needs.",
    cta: "Book a detail",
    services: [
      ["Interior", "Seats, carpets, and the dust that a drive-through wash leaves behind."],
      ["Exterior wash", "A careful wash and dry for daily drivers."],
      ["Paint care", "We look at the paint and tell you what it needs."],
      ["Protection", "Coatings and sealants when the paint is ready for them."],
    ],
  },
  "auto-repair": {
    headline: "The shop that tells you what is wrong.",
    subhead: "Diagnostics, maintenance, and repairs. You hear the plan before work starts.",
    cta: "Call the shop",
    services: [
      ["Diagnostics", "Find the cause before replacing parts."],
      ["Maintenance", "Oil, filters, and the service the car is due for."],
      ["Brakes", "Inspection and repair when the pedal or the noise changes."],
      ["Tires", "Replacement and simple tire service when the shop offers it."],
    ],
  },
  barbershop: {
    headline: "Cuts, straight through.",
    subhead: "A neighborhood barbershop. Walk in or call and ask about the wait.",
    cta: "See hours",
    services: [
      ["Haircut", "A cut that matches how you actually wear your hair."],
      ["Beard trim", "Shape and cleanup."],
      ["Kids' cut", "Shorter visits for children who are ready to sit."],
      ["Shave", "A shave when you want one and the chair is free."],
    ],
  },
  church: {
    headline: "You are welcome to visit.",
    subhead: "Service times, what a first visit is like, and how to reach the office.",
    cta: "Plan your visit",
    services: [
      ["Sunday gathering", "Add the real service times in Hours."],
      ["Kids", "What children do during the gathering, once you write it in."],
      ["Community", "The weekly groups you actually host."],
    ],
  },
  cleaning: {
    headline: "A cleaner house, on a schedule that fits.",
    subhead: "Recurring and one-time cleaning. Tell us the rooms and how you like them kept.",
    cta: "Get a cleaning quote",
    services: [
      ["Recurring cleaning", "A regular visit at the interval you choose."],
      ["One-time cleaning", "A single visit when you need the house reset."],
      ["Move-in and move-out", "Empty or nearly empty homes."],
      ["Offices", "Small offices and shops, if you take that work."],
    ],
  },
  contractor: {
    headline: "The job, explained before it starts.",
    subhead: "Repairs and remodeling for homes nearby. Call or ask for a quote and we will walk the work with you.",
    cta: "Request a quote",
    services: [
      ["Repairs", "The punch list of things that need a skilled fix."],
      ["Kitchens", "Updates when a kitchen is part of the work."],
      ["Baths", "Bath updates and repairs."],
      ["Decks and exterior", "Outdoor work when that is what you build."],
    ],
  },
  electrician: {
    headline: "Electrical work, explained before it starts.",
    subhead: "Panels, outlets, lighting, and troubleshooting. Ask what the job needs before we start.",
    cta: "Call the electrician",
    services: [
      ["Troubleshooting", "Find the fault before swapping parts."],
      ["Panels", "Panel work when the service needs it."],
      ["Outlets and switches", "Repairs and new locations."],
      ["Lighting", "Fixture swaps and lighting plans."],
    ],
  },
  "food-truck": {
    headline: "Food from the window, wherever we are parked.",
    subhead: "See the hours and add today's stop so people can find the truck.",
    cta: "See hours and location",
    services: [
      ["Plates", "The main things on the menu."],
      ["Sides", "What you serve next to the main plate."],
      ["Drinks", "What is in the cooler."],
      ["Catering", "Drop-off for a group, if you offer it."],
    ],
  },
  hvac: {
    headline: "Heat and air that keep up.",
    subhead: "Repairs, maintenance, and system replacements. We will say what the system is doing before we talk about parts.",
    cta: "Call for service",
    services: [
      ["Repairs", "When the system stops heating or cooling."],
      ["Maintenance", "A seasonal check before the weather turns."],
      ["Heating", "Furnaces and heat pumps."],
      ["Cooling", "Air conditioners and heat pumps."],
    ],
  },
  "lawn-care": {
    headline: "A yard that looks looked-after.",
    subhead: "Mowing, cleanup, and seasonal yard work. Ask for a quote for your lot.",
    cta: "Get a yard quote",
    services: [
      ["Mowing", "Regular cuts through the growing season."],
      ["Edging and trimming", "The edges a mower does not reach."],
      ["Seasonal cleanup", "Leaves and the beds at the turn of the season."],
      ["Beds and planting", "Planting work when you offer it."],
    ],
  },
  "nail-salon": {
    headline: "A quiet chair and a careful set.",
    subhead: "Manicures, pedicures, and nail sets. Call or write for the next opening.",
    cta: "Book now",
    services: [
      ["Manicure", "A careful manicure."],
      ["Pedicure", "A careful pedicure."],
      ["Nail sets", "Sets and fills for the styles you offer."],
      ["Nail care", "Repairs and upkeep between appointments."],
    ],
  },
  plumbing: {
    headline: "Plumbing help, without the runaround.",
    subhead: "Leaks, drains, water heaters, and fixtures. Call or ask for a visit.",
    cta: "Request a visit",
    services: [
      ["Drains", "Slow or stopped drains."],
      ["Leaks", "Supply lines, fixtures, and the wet spot you cannot place."],
      ["Water heaters", "When the hot water gives out."],
      ["Fixtures", "Faucets, toilets, and disposals."],
    ],
  },
  preschool: {
    headline: "A calm day for little kids.",
    subhead: "Ages, hours, and how to ask for a tour. Write in what a day actually looks like.",
    cta: "Request a tour",
    services: [
      ["Infants", "The youngest room, if you have one."],
      ["Toddlers", "The toddler day."],
      ["Preschool", "The preschool day."],
      ["After school", "Care after the school day, if you offer it."],
    ],
  },
  "pressure-washing": {
    headline: "The outside, washed back to the surface.",
    subhead: "Houses, driveways, and decks. Tell us what you want cleaned and we will quote the job.",
    cta: "Get an estimate",
    services: [
      ["Houses", "Siding and the outside of the house."],
      ["Driveways", "Concrete and other hard surfaces."],
      ["Decks and fences", "Wood and the outdoor pieces around the house."],
      ["Gutters", "Gutter exteriors, if you wash them."],
    ],
  },
  remodeling: {
    headline: "Kitchens, baths, and the rooms you use.",
    subhead: "Remodeling for homes nearby. We look at the space and talk through the work before it starts.",
    cta: "Get a remodel quote",
    services: [
      ["Kitchens", "Kitchen remodels."],
      ["Baths", "Bath remodels."],
      ["Decks", "Decks and outdoor rooms."],
      ["Interior updates", "The other rooms you remodel."],
    ],
  },
  restaurant: {
    headline: "A table, a plate, and the hours we are open.",
    subhead: "See what is cooking, when the doors are open, and how to reach the restaurant.",
    cta: "See hours",
    services: [
      ["Dinner", "What you plate in the evening."],
      ["Lunch", "The midday menu, if you serve it."],
      ["Drinks", "What you pour."],
      ["Takeout", "How to order food to go."],
    ],
  },
  salon: {
    headline: "A haircut that still looks like you.",
    subhead: "Cuts and color in a neighborhood salon. Call or write for the next opening.",
    cta: "Book an appointment",
    services: [
      ["Haircut", "Cuts for the way you wear your hair."],
      ["Color", "Color services you actually offer."],
      ["Style", "Blowouts and styling for an event or a regular visit."],
      ["Treatments", "Conditioning and repair, if that is on the menu."],
    ],
  },
  farm: {
    headline: "Food from the farm, ordered by text.",
    subhead: "Text or call to order. Ask what is available and for current prices.",
    cta: "See the shop",
    services: [
      ["Meat", "The cuts the farm has right now. Ask what is available."],
      ["Eggs", "Eggs from the farm. Ask what is available."],
    ],
  },
  tattoo: {
    headline: "Custom work, booked with the artist.",
    subhead: "Look through the artists, then send an idea. A booking starts as a conversation.",
    cta: "Start an inquiry",
    services: [
      ["Custom tattoos", "Pieces drawn for one person."],
      ["Cover-ups", "Work over an existing tattoo, when the artist can do it."],
      ["Touch-ups", "Healed work that needs a follow-up."],
      ["Consultations", "A conversation before anything is booked."],
    ],
  },
};

function aboutText(name) {
  return `${name} is an independent local business. Add a short note about the owner, the crew, and the kind of work you take.`;
}

function seedFor(slug) {
  const seed = SEEDS[slug];
  if (!seed) {
    throw new Error(`No starter copy for preset: ${slug}`);
  }
  return seed;
}

module.exports = { HOURS, SEEDS, aboutText, seedFor };
