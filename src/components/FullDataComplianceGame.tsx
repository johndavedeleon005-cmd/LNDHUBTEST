import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import { FoodSafetyDoc } from '../types/foodSafety';

export type GameShellState =
  | 'TITLE_MENU'
  | 'WHEEL_STAGE'
  | 'QUIZ_POPUP'
  | 'PAUSED'
  | 'VICTORY'
  | 'GAME_OVER';

export type DifficultyLevel = 'easy' | 'medium' | 'expert';

export interface DifficultyConfig {
  id: DifficultyLevel;
  label: string;
  tierName: string;
  timerSeconds: number;
  pointMultiplier: number;
  multiplierLabel: string;
  description: string;
  accentText: string;
  accentBorder: string;
  accentBg: string;
}

const DIFFICULTY_CONFIG: Record<DifficultyLevel, DifficultyConfig> = {
  easy: {
    id: 'easy',
    label: 'Easy',
    tierName: 'Foundational Training',
    timerSeconds: 30,
    pointMultiplier: 1.0,
    multiplierLabel: '1.0x',
    description: '30s response window · Standard 1.0x scoring for onboarding & refresher drills.',
    accentText: 'text-emerald-400',
    accentBorder: 'border-emerald-500/70',
    accentBg: 'bg-emerald-950/40',
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    tierName: 'Standard QA Competency',
    timerSeconds: 20,
    pointMultiplier: 1.5,
    multiplierLabel: '1.5x',
    description: '20s response window · 1.5x point multiplier for active BOH shift verification.',
    accentText: 'text-amber-400',
    accentBorder: 'border-amber-500/70',
    accentBg: 'bg-amber-950/40',
  },
  expert: {
    id: 'expert',
    label: 'Expert',
    tierName: 'Audit Readiness Blitz',
    timerSeconds: 12,
    pointMultiplier: 2.5,
    multiplierLabel: '2.5x',
    description: '12s rapid response window · 2.5x point multiplier for Head Office audit prep.',
    accentText: 'text-rose-400',
    accentBorder: 'border-rose-500/70',
    accentBg: 'bg-rose-950/40',
  },
};

const BRAND_LOGO_URL = './assets/aistudio/JN_HOTPOT_LOGO_d76d212e.webp';

export interface WheelCategorySlice {
  id: string;
  label: string;
  shortTitle: string;
  subCode: string;
  color: string;
  darkColor: string;
  accentColor: string;
  multiplier: number;
  matchCategories: string[];
}

const WHEEL_SLICES: WheelCategorySlice[] = [
  {
    id: 'cat-temp',
    label: 'BOH Cold Chain & Cooking Temps',
    shortTitle: 'BOH Cold Chain & Temps',
    subCode: '0°C–4°C · -18°C · ≥74°C',
    color: '#0284c7',
    darkColor: '#082f49',
    accentColor: '#38bdf8',
    multiplier: 1,
    matchCategories: ['Temperature & Cold Chain'],
  },
  {
    id: 'cat-colors',
    label: 'BOH Cutting Boards & Meat Plates',
    shortTitle: 'BOH Boards & Meat Plates',
    subCode: 'IKQA-SOP#010 Color Matrix',
    color: '#d97706',
    darkColor: '#451a03',
    accentColor: '#fbbf24',
    multiplier: 1,
    matchCategories: ['Operations & Maintenance'],
  },
  {
    id: 'cat-hygiene',
    label: 'BOH 6-Step Handwash & Kitchen PPE',
    shortTitle: 'BOH Handwash & Hygiene',
    subCode: 'SOP#001 · #002 · #008',
    color: '#059669',
    darkColor: '#064e3b',
    accentColor: '#34d399',
    multiplier: 1,
    matchCategories: ['Uniform & Visitor'],
  },
  {
    id: 'cat-allergens',
    label: 'BOH Big 9 Allergens & Cross-Contact',
    shortTitle: 'BOH Big 9 Allergens',
    subCode: 'IKQAP#002 · #004 · SOP#005',
    color: '#e11d48',
    darkColor: '#4c0519',
    accentColor: '#fb7185',
    multiplier: 1,
    matchCategories: ['Allergens & Health'],
  },
  {
    id: 'cat-checklists',
    label: 'BOH Wire Slicer & Retention Samples',
    shortTitle: 'BOH Slicer & Retention',
    subCode: 'SOP#011 (100g) · SOP#012 (150g)',
    color: '#7c3aed',
    darkColor: '#2e1065',
    accentColor: '#a78bfa',
    multiplier: 1,
    matchCategories: ['Operations & Maintenance', 'Corporate & Quality'],
  },
  {
    id: 'cat-sanitation',
    label: 'BOH Towels, Waste Crushing & Pest IPM',
    shortTitle: 'BOH Towels, Waste & IPM',
    subCode: 'IKQAP#015 · SOP#003 · #009',
    color: '#0d9488',
    darkColor: '#134e4a',
    accentColor: '#2dd4bf',
    multiplier: 1,
    matchCategories: ['Sanitation & Pest'],
  },
  {
    id: 'cat-receiving',
    label: 'BOH 5S Chiller Hierarchy & FEFO',
    shortTitle: 'BOH 5S Chiller & FEFO',
    subCode: 'IKQAP#011 · SOP#004 · #006',
    color: '#ea580c',
    darkColor: '#431407',
    accentColor: '#fb923c',
    multiplier: 1,
    matchCategories: ['Receiving & Storage'],
  },
  {
    id: 'cat-jackpot',
    label: '2X JACKPOT: BOH CCP & Probe Calibration',
    shortTitle: '2X BOH CCP & Calibration',
    subCode: 'IKQAP#020 · 0.0°C Ice-Point',
    color: '#ca8a04',
    darkColor: '#422006',
    accentColor: '#fde047',
    multiplier: 2,
    matchCategories: ['ALL'],
  },
];

export interface QuizQuestionItem {
  id: string;
  sliceId: string;
  categoryLabel: string;
  docId?: string;
  docCode: string;
  docTitle: string;
  question: string;
  options: string[];
  answerIndex: number;
  explanation: string;
}

// High-yield Back of the House (BOH) Kitchen Food Safety questions covering all 8 BOH wheel categories
const SUPPLEMENTAL_FLOOR_QUESTIONS: QuizQuestionItem[] = [
  {
    id: 'boh-temp-1',
    sliceId: 'cat-temp',
    categoryLabel: 'BOH Cold Chain & Cooking Temps',
    docCode: 'IKQAP#001',
    docTitle: 'BOH Cold Chain & Temperature Control Policy',
    question: 'In the Back of the House (BOH) kitchen, what are the mandatory operating temperature ranges for Walk-In Chillers vs. Walk-In Freezers?',
    options: [
      'Walk-In Chiller: 0°C to 4°C; Walk-In Freezer: -18°C or below',
      'Walk-In Chiller: 5°C to 10°C; Walk-In Freezer: -5°C to 0°C',
      'Walk-In Chiller: 8°C to 12°C; Walk-In Freezer: -10°C',
      'Walk-In Chiller: -2°C to 10°C; Walk-In Freezer: 0°C',
    ],
    answerIndex: 0,
    explanation: 'IKQAP#001 strictly requires BOH chillers to operate at 0°C to 4°C and freezers at -18°C or colder to arrest pathogen growth.',
  },
  {
    id: 'boh-temp-2',
    sliceId: 'cat-temp',
    categoryLabel: 'BOH Cold Chain & Cooking Temps',
    docCode: 'IKQAP#001',
    docTitle: 'Temperature Danger Zone & 1-Hour Rule',
    question: 'What temperature range defines the bacterial Temperature Danger Zone (TDZ), and what is the maximum cumulative time BOH ingredients may remain in it during active prep?',
    options: [
      '0°C to 15°C for up to 4 hours',
      '5°C to 60°C for a maximum of 1 hour (with 30-minute small-batch prep rules)',
      '10°C to 80°C for up to 3 hours',
      '20°C to 100°C with no time limit',
    ],
    answerIndex: 1,
    explanation: 'Pathogens multiply rapidly between 5°C and 60°C. BOH policy limits active prep exposure to 30 minutes per batch and never more than 1 hour in the Danger Zone.',
  },
  {
    id: 'boh-temp-3',
    sliceId: 'cat-temp',
    categoryLabel: 'BOH Cold Chain & Cooking Temps',
    docCode: 'IKQAP#003',
    docTitle: 'Thermal Kill-Step & Soup Base Reheating',
    question: 'When cooking poultry, reheating soup bases, or preparing high-risk BOH proteins, what minimum internal core temperature must be reached for at least 15 seconds?',
    options: [
      '55°C for 5 seconds',
      '63°C for 10 seconds',
      '74°C (165°F) or higher for at least 15 seconds (and boiling ≥85°C–100°C for hotpot broths)',
      '45°C warm holding',
    ],
    answerIndex: 2,
    explanation: 'IKQAP#003 mandates a minimum internal core temperature of ≥74°C for 15 seconds as the thermal lethality kill-step for vegetative pathogens.',
  },
  {
    id: 'boh-temp-4',
    sliceId: 'cat-temp',
    categoryLabel: 'BOH Cold Chain & Cooking Temps',
    docCode: 'IKQA-SOP#006',
    docTitle: '15-Minute Cold Chain Receiving Rule',
    question: 'Once chilled or frozen meats and seafood are inspected at the BOH receiving bay, within how many minutes must they be transferred into the Walk-In Chiller or Freezer?',
    options: [
      'Within 15 minutes maximum',
      'Within 60 minutes',
      'At the end of the afternoon shift',
      'Within 2 hours',
    ],
    answerIndex: 0,
    explanation: 'IKQA-SOP#006 enforces the 15-Minute Cold Chain Transfer Rule from the receiving dock into cold storage so surface temperatures never enter the Danger Zone.',
  },
  {
    id: 'boh-temp-5',
    sliceId: 'cat-temp',
    categoryLabel: 'BOH Cold Chain & Cooking Temps',
    docCode: 'IKQA-SOP#007',
    docTitle: 'Approved BOH Thawing Methods',
    question: 'Which of the following is an approved BOH method for thawing frozen meat blocks or seafood?',
    options: [
      'Leaving frozen meat on a prep table overnight at ambient room temperature',
      'Thawing inside the Walk-In Chiller at 0°C–4°C in a drip tray (or under cold potable running water ≤21°C for ≤2 hours)',
      'Soaking in standing hot water at 45°C',
      'Placing near the wok stove exhaust hood',
    ],
    answerIndex: 1,
    explanation: 'Ambient room-temperature or hot-water thawing is strictly prohibited. BOH staff must thaw inside the 0°C–4°C chiller or under cold potable running water ≤21°C.',
  },
  {
    id: 'supp-boards-1',
    sliceId: 'cat-colors',
    categoryLabel: 'BOH Cutting Boards & Meat Plates',
    docCode: 'IKQA-SOP#010',
    docTitle: 'Color-Coded Cutting Board Matrix',
    question: 'In the BOH prep kitchen, which cutting board color is strictly designated for slicing Raw Seafood (fish, shrimp, squid) to prevent cross-contamination?',
    options: [
      'Red Cutting Board',
      'Blue Cutting Board',
      'Yellow Cutting Board',
      'White Cutting Board',
    ],
    answerIndex: 1,
    explanation: 'Under IKQA-SOP#010, Blue is for Raw Seafood, Red for Raw Meat (Beef/Pork/Lamb), Yellow for Raw Poultry, Green for Washed Produce, Brown for Cooked Meat/Dairy, and White for Allergen-Free prep.',
  },
  {
    id: 'boh-boards-2',
    sliceId: 'cat-colors',
    categoryLabel: 'BOH Cutting Boards & Meat Plates',
    docCode: 'IKQA-SOP#010',
    docTitle: 'BOH Cutting Board Color Assignment',
    question: 'Which two cutting board colors are assigned to (1) Raw Red Meat (Beef/Pork/Mutton) and (2) Raw Poultry (Chicken/Duck) in the BOH butcher station?',
    options: [
      'Red for Raw Red Meat; Yellow for Raw Poultry',
      'Green for Raw Red Meat; White for Raw Poultry',
      'Brown for Raw Red Meat; Blue for Raw Poultry',
      'White for both Raw Red Meat and Raw Poultry',
    ],
    answerIndex: 0,
    explanation: 'IKQA-SOP#010 assigns Red cutting boards and red-handled knives to Raw Red Meat, and Yellow cutting boards/knives to Raw Poultry to prevent Salmonella and E. coli cross-contamination.',
  },
  {
    id: 'supp-plates-1',
    sliceId: 'cat-colors',
    categoryLabel: 'BOH Cutting Boards & Meat Plates',
    docCode: 'IKQA-SOP#010',
    docTitle: 'Jiangnan Hotpot Raw Meat Plate Color Coding',
    question: 'At the BOH meat slicer station, which plate color combination is used exclusively for plating sliced US Beef vs. Pork Belly vs. Angus Beef?',
    options: [
      'Red/Yellow plate for US Beef; Brown/Green plate for Pork Belly; Orange plate for Angus Beef',
      'White plate for US Beef; Blue plate for Pork Belly; Green plate for Angus Beef',
      'Green plate for US Beef; Red plate for Pork Belly; Black plate for Angus Beef',
      'Any plate color is allowed as long as it is garnished',
    ],
    answerIndex: 0,
    explanation: 'IKQA-SOP#010 mandates Red/Yellow plates for US Beef, Brown/Green plates for Pork Belly, and Orange plates for Premium Angus Beef for instant visual allergen and species identification.',
  },
  {
    id: 'boh-hygiene-1',
    sliceId: 'cat-hygiene',
    categoryLabel: 'BOH 6-Step Handwash & Kitchen PPE',
    docCode: 'IKQA-SOP#001',
    docTitle: 'BOH 6-Step Handwashing Standard',
    question: 'What is the mandatory total duration and minimum active soap-scrubbing time for the BOH 6-Step Handwashing procedure?',
    options: [
      '10 seconds total with a quick water rinse',
      '40 to 60 seconds total, including at least 20 seconds of active lathering and scrubbing with antibacterial soap',
      '15 seconds using cold water only',
      'Hand sanitizer alone replaces handwashing after handling raw poultry',
    ],
    answerIndex: 1,
    explanation: 'IKQA-SOP#001 requires 40–60 seconds total handwashing at a dedicated hand sink (38°C–43°C warm water) with at least 20 seconds of vigorous 6-step soap scrubbing.',
  },
  {
    id: 'boh-hygiene-2',
    sliceId: 'cat-hygiene',
    categoryLabel: 'BOH 6-Step Handwash & Kitchen PPE',
    docCode: 'IKQA-SOP#002',
    docTitle: 'BOH Bare Below the Elbows & Jewelry Policy',
    question: 'Under the BOH "Bare Below the Elbows" hygiene standard, which items are strictly PROHIBITED on the kitchen prep line?',
    options: [
      'Clean chef coat and hairnet',
      'Watches, bracelets, rings with stones, nail polish, false fingernails, and personal mobile phones',
      'Disposable blue nitrile gloves',
      'Slip-resistant safety clogs',
    ],
    answerIndex: 1,
    explanation: 'IKQA-SOP#002 and SOP#008 prohibit wristwatches, bracelets, stoned rings, nail polish/artificial nails, and personal cell phones in BOH prep zones because they harbor bacteria and cause physical contamination.',
  },
  {
    id: 'boh-hygiene-3',
    sliceId: 'cat-hygiene',
    categoryLabel: 'BOH 6-Step Handwash & Kitchen PPE',
    docCode: 'IKQA-SOP#002',
    docTitle: 'BOH Wound Care & Blue Detectable Bandage Protocol',
    question: 'If a BOH line cook has a minor cut on their finger, how must it be dressed before they handle food or equipment?',
    options: [
      'Leave it uncovered so it can breathe',
      'Cover with a skin-colored bandage only',
      'Clean and seal with a waterproof high-visibility BLUE detectable bandage, then wear a single-use disposable glove over that hand',
      'Wrap with a green kitchen wiping towel',
    ],
    answerIndex: 2,
    explanation: 'IKQA-SOP#002 mandates a waterproof high-visibility blue detectable bandage covered by a single-use glove so neither Staphylococcus aureus nor the bandage can contaminate food.',
  },
  {
    id: 'boh-allergens-1',
    sliceId: 'cat-allergens',
    categoryLabel: 'BOH Big 9 Allergens & Cross-Contact',
    docCode: 'IKQAP#004',
    docTitle: 'Big 9 Allergen Cross-Contact Prevention in BOH',
    question: 'When the BOH kitchen receives an order flagged with a severe Big 9 Food Allergy (e.g., Peanut, Shellfish, or Sesame), what protocol must the prep cook follow?',
    options: [
      'Use the same tongs and cutting board after wiping them with a dry cloth',
      'Wash hands, put on fresh gloves, use a sanitized White allergen-safe cutting board and dedicated utensils, and plate separately',
      'Simply pick the garnish off the top of the dish',
      'Cook the dish at a slightly higher temperature to destroy the allergen protein',
    ],
    answerIndex: 1,
    explanation: 'Cooking does not destroy allergen proteins. IKQAP#004 requires fresh gloves, a dedicated sanitized White cutting board and clean tools, and strict separation from standard prep lines.',
  },
  {
    id: 'boh-allergens-2',
    sliceId: 'cat-allergens',
    categoryLabel: 'BOH Big 9 Allergens & Cross-Contact',
    docCode: 'IKQAP#004',
    docTitle: 'The Big 9 Major Food Allergens',
    question: 'Which list accurately represents the Big 9 Major Food Allergens tracked across all Jiangnan Hotpot broths, dipping sauces, and BOH prep items?',
    options: [
      'Milk, Eggs, Fish, Crustacean Shellfish, Tree Nuts, Peanuts, Wheat, Soybeans, and Sesame',
      'Rice, Potatoes, Lettuce, Apples, Beef, Pork, Chicken, Salt, and Sugar',
      'Only Peanuts and Shellfish',
      'Garlic, Onion, Ginger, and Chili Pepper',
    ],
    answerIndex: 0,
    explanation: 'IKQAP#004 tracks all Big 9 Major Allergens: Milk, Eggs, Fish, Crustacean Shellfish, Tree Nuts, Peanuts, Wheat, Soybeans, and Sesame.',
  },
  {
    id: 'supp-slicer-1',
    sliceId: 'cat-checklists',
    categoryLabel: 'BOH Wire Slicer & Retention Samples',
    docCode: 'IKQA-SOP#012',
    docTitle: 'Luncheon Meat Wire Slicer Standard',
    question: 'What is the mandatory portion weight, slice count, and PPE requirement when operating the BOH Luncheon Meat Wire Slicer?',
    options: [
      '100g ± 10g (5 slices) with latex gloves only',
      '150g ± 5g (8 even slices) while wearing a cut-resistant glove on the non-dominant hand',
      '200g ± 15g (10 slices) with bare hands',
      '250g exact weight with cotton gloves',
    ],
    answerIndex: 1,
    explanation: 'IKQA-SOP#012 mandates checking wire tension before slicing, wearing a cut-resistant glove, and portioning luncheon meat to 150g ± 5g (8 uniform slices).',
  },
  {
    id: 'supp-retention-1',
    sliceId: 'cat-checklists',
    categoryLabel: 'BOH Wire Slicer & Retention Samples',
    docCode: 'IKQA-SOP#011',
    docTitle: 'BOH Food Retention Sample Collection',
    question: 'What is the required minimum weight and refrigerated holding duration for official BOH Food Retention Samples?',
    options: [
      'At least 50g held for 12 hours in the freezer',
      'At least 100g collected with an alcohol-sanitized spoon and stored at 0°C–4°C for 48 hours',
      '25g held at room temperature for 24 hours',
      '500g held for 7 days',
    ],
    answerIndex: 1,
    explanation: 'IKQA-SOP#011 requires collecting at least 100g of each high-risk batch in a labeled sterile container and holding it at 0°C to 4°C for 48 hours.',
  },
  {
    id: 'supp-towels-1',
    sliceId: 'cat-sanitation',
    categoryLabel: 'BOH Towels, Waste Crushing & Pest IPM',
    docCode: 'IKQAP#015',
    docTitle: 'BOH Color-Coded Wiping Towel & Thermal Laundering Policy',
    question: 'Under IKQAP#015, which wiping towel color is assigned to BOH Kitchen & Food Prep Lines, and what thermal laundering temperature is required?',
    options: [
      'Green Towel for BOH Kitchen & Prep Lines (White for clean dishes/cutlery; Yellow for handwashing sink), thermally laundered at ≥71°C for at least 25 minutes',
      'Blue Towel for all BOH prep tables, rinsed in cold water only',
      'Same towel color used across restrooms, dining tables, and raw meat counters',
      'Dry paper bags reused across shifts',
    ],
    answerIndex: 0,
    explanation: 'IKQAP#015 designates Green towels for BOH Kitchen & Prep Lines, White for clean wares, Yellow for handwashing sinks, and requires thermal sanitizing at ≥71°C for 25 minutes.',
  },
  {
    id: 'supp-waste-1',
    sliceId: 'cat-sanitation',
    categoryLabel: 'BOH Towels, Waste Crushing & Pest IPM',
    docCode: 'IKQA-SOP#009',
    docTitle: 'BOH Waste Management & Reject Can Crushing',
    question: 'Why does IKQA-SOP#009 require BOH staff to physically crush/deform rejected cans and douse spoiled food before placing them in the disposal bin?',
    options: [
      'To make them heavier for weighing',
      'To permanently prevent accidental re-entry or unauthorized reuse in the BOH kitchen production line',
      'To sharpen the can opener blade',
      'It is optional and only done once a month',
    ],
    answerIndex: 1,
    explanation: 'IKQA-SOP#009 mandates crushing or puncturing rejected cans and spoiling condemned food so it can never be accidentally returned to active BOH inventory.',
  },
  {
    id: 'boh-pest-1',
    sliceId: 'cat-sanitation',
    categoryLabel: 'BOH Towels, Waste Crushing & Pest IPM',
    docCode: 'IKQA-SOP#003',
    docTitle: 'BOH Integrated Pest Management (IPM) & EFK Placement',
    question: 'Under BOH Integrated Pest Management (IKQA-SOP#003), what is the maximum allowable door sweep gap and the minimum clearance between Electric Fly Killers (EFK) and exposed food prep tables?',
    options: [
      'Door gap ≤ 6mm (1/4 inch); EFK units mounted at least 2 to 3 meters away from exposed food prep surfaces',
      'Door gap up to 5cm; EFK mounted directly above the meat slicing board',
      'Leave back kitchen doors propped open for ventilation',
      'Use loose rat poison pellets on food prep counters',
    ],
    answerIndex: 0,
    explanation: 'IKQA-SOP#003 enforces a ≤6mm door sweep gap to block rodent entry and requires EFK UV units to be placed at least 2–3 meters away from open food so insect fragments never fall onto prep surfaces.',
  },
  {
    id: 'supp-5s-chiller-1',
    sliceId: 'cat-receiving',
    categoryLabel: 'BOH 5S Chiller Hierarchy & FEFO',
    docCode: 'IKQAP#011',
    docTitle: '5S Walk-In Chiller Top-to-Bottom Storage Hierarchy',
    question: 'In the BOH 5S Walk-In Chiller rack hierarchy, where must Raw Poultry (chicken/duck) always be stored?',
    options: [
      'Top Shelf (Shelf 1) next to Ready-to-Eat foods',
      'Second Shelf (Shelf 2) above Whole Seafood',
      'Middle Shelf (Shelf 3) above Ground Meat',
      'Bottom Shelf in leak-proof trays (at least 15cm / 6 inches off the floor) so juices can never drip onto other foods',
    ],
    answerIndex: 3,
    explanation: 'Top-to-Bottom BOH Chiller Hierarchy (IKQAP#011): Top: Ready-to-Eat/Cooked -> Washed Produce -> Whole Seafood/Meats -> Ground Meats -> Bottom Shelf: Raw Poultry (with 15cm floor clearance).',
  },
  {
    id: 'supp-fefo-1',
    sliceId: 'cat-receiving',
    categoryLabel: 'BOH 5S Chiller Hierarchy & FEFO',
    docCode: 'IKQA-SOP#004',
    docTitle: 'BOH FIFO & FEFO Inventory Rotation Precedence',
    question: 'If a newly delivered batch of BOH hotpot fish tofu has an EARLIER expiration date than a batch delivered last week, which rotation rule governs?',
    options: [
      'FIFO strictly applies; always use last week’s delivery first',
      'FEFO (First-Expired, First-Out) overrides FIFO; place the earlier-expiring batch in front to be used first',
      'Mix both batches together in the same Cambro container',
      'Remove the date labels from both containers',
    ],
    answerIndex: 1,
    explanation: 'Under IKQA-SOP#004, FEFO (First-Expired, First-Out) always takes precedence over FIFO for any product with a printed expiration or use-by date.',
  },
  {
    id: 'boh-receiving-2',
    sliceId: 'cat-receiving',
    categoryLabel: 'BOH 5S Chiller Hierarchy & FEFO',
    docCode: 'IKQA-SOP#006',
    docTitle: 'BOH Canned Goods Inspection & Swollen Can Rejection',
    question: 'During BOH receiving or dry store inspection, what must a kitchen staff member do if they find a swollen, bulging, or severely dented seam can?',
    options: [
      'Use it immediately in the first batch of soup base',
      'Puncture the lid to release the gas and store it in the chiller',
      'Immediately reject/quarantine the can (potential Clostridium botulinum neurotoxin hazard), log it, and crush/deform it prior to disposal',
      'Wipe the outside with alcohol and keep it on the shelf',
    ],
    answerIndex: 2,
    explanation: 'Swollen or bulging cans indicate gas production by Clostridium botulinum. IKQA-SOP#006 and SOP#009 require immediate rejection, quarantine logging, and can crushing.',
  },
  {
    id: 'supp-calibration-1',
    sliceId: 'cat-jackpot',
    categoryLabel: '2X JACKPOT: BOH CCP & Probe Calibration',
    docCode: 'IKQAP#020',
    docTitle: 'BOH Probe Thermometer Ice-Point Calibration',
    question: 'What is the required temperature reading and acceptable tolerance when calibrating a BOH food probe thermometer in a 50/50 crushed ice and potable water slurry?',
    options: [
      '0.0°C (±0.5°C tolerance, i.e., -0.5°C to +0.5°C)',
      '4.0°C (±2.0°C tolerance)',
      '-18.0°C in the deep freezer',
      '10.0°C under running tap water',
    ],
    answerIndex: 0,
    explanation: 'Under IKQAP#020, the Ice-Point Method requires submerging the probe stem in a 50/50 crushed ice-water slurry and verifying it reads 0.0°C within ±0.5°C.',
  },
  {
    id: 'boh-jackpot-2',
    sliceId: 'cat-jackpot',
    categoryLabel: '2X JACKPOT: BOH CCP & Probe Calibration',
    docCode: 'IKQAP#020',
    docTitle: 'BOH Probe Sanitization Between Measurements',
    question: 'How must a BOH QA or kitchen cook sanitize a digital stem thermometer probe BEFORE and BETWEEN probing different food items (e.g., raw chicken to cooked beef)?',
    options: [
      'Wipe it on their apron',
      'Clean off food residue and wipe with a 70% Isopropyl Alcohol prep pad (allowing it to air-dry) before probing the next food item',
      'Dip it into the hotpot broth',
      'Thermometer probes only need cleaning once a week',
    ],
    answerIndex: 1,
    explanation: 'IKQAP#020 mandates wiping the probe stem with a 70% Isopropyl Alcohol swab and allowing it to air-dry before and between every food temperature check to prevent cross-contamination.',
  },
];

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  shape: 'dot' | 'ribbon' | 'star';
  rotation: number;
  vRot: number;
}

interface SoundRipple {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
  lineWidth: number;
  arcOnly?: boolean;
}

interface FloatingChimeBanner {
  active: boolean;
  text: string;
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
}

// Procedural Web Audio Synthesizer for Spin Whoosh, Brass Peg Ticks, and Celebratory Bell Chimes
class QuizShowAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  public muted: boolean = false;

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = Math.floor(ctx.sampleRate * 0.45);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private playBellNote(
    ctx: AudioContext,
    freq: number,
    startTime: number,
    duration: number,
    volume: number,
    shimmerRatio = 2.0
  ) {
    // Fundamental warm chime tone
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, startTime);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);

    // Sparkling harmonic overtone bell
    const overtone = ctx.createOscillator();
    const overtoneGain = ctx.createGain();
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * shimmerRatio, startTime);
    overtoneGain.gain.setValueAtTime(0.0001, startTime);
    overtoneGain.gain.linearRampToValueAtTime(volume * 0.42, startTime + 0.008);
    overtoneGain.gain.exponentialRampToValueAtTime(0.0005, startTime + duration * 0.72);
    overtone.connect(overtoneGain);
    overtoneGain.connect(ctx.destination);
    overtone.start(startTime);
    overtone.stop(startTime + duration * 0.75);
  }

  playSpinLaunchWhoosh() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Filtered kinetic air whoosh
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(2.4, now);
    filter.frequency.setValueAtTime(240, now);
    filter.frequency.exponentialRampToValueAtTime(1650, now + 0.24);
    filter.frequency.exponentialRampToValueAtTime(520, now + 0.42);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, now);
    noiseGain.gain.linearRampToValueAtTime(0.11, now + 0.08);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.44);

    // 2. Crisp rising launch sweep chime
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(660, now + 0.22);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  playWheelPegTick(speedRatio: number) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const clampedSpeed = Math.max(0, Math.min(1, speedRatio));

    // Crisp brass peg click
    const clickOsc = ctx.createOscillator();
    const clickGain = ctx.createGain();
    clickOsc.type = 'triangle';
    const startFreq = 460 + clampedSpeed * 560;
    clickOsc.frequency.setValueAtTime(startFreq, now);
    clickOsc.frequency.exponentialRampToValueAtTime(190, now + 0.036);
    clickGain.gain.setValueAtTime(0.095 + clampedSpeed * 0.035, now);
    clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.042);
    clickOsc.connect(clickGain);
    clickGain.connect(ctx.destination);
    clickOsc.start(now);
    clickOsc.stop(now + 0.045);

    // Subtle warm flapper body thud (more audible as the wheel slows down for suspense)
    const bodyOsc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    bodyOsc.type = 'sine';
    bodyOsc.frequency.setValueAtTime(165 + clampedSpeed * 70, now);
    bodyOsc.frequency.exponentialRampToValueAtTime(75, now + 0.05);
    bodyGain.gain.setValueAtTime(0.05 + (1 - clampedSpeed) * 0.04, now);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    bodyOsc.connect(bodyGain);
    bodyGain.connect(ctx.destination);
    bodyOsc.start(now);
    bodyOsc.stop(now + 0.06);
  }

  playCategoryLocked(isJackpot: boolean) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (isJackpot) {
      // Golden 2X Jackpot sparkling glissando + celebratory major-9th bell chord
      const arp = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51, 1567.98];
      arp.forEach((freq, idx) => {
        this.playBellNote(ctx, freq, now + idx * 0.055, 0.42, 0.13, 2.0);
      });
      // Sustained warm celebratory chord shimmer
      [523.25, 659.25, 783.99, 1046.5].forEach((freq) => {
        this.playBellNote(ctx, freq, now + 0.36, 0.68, 0.08, 3.0);
      });
    } else {
      // Celebratory BOH Category Lock chime arpeggio (C5 - E5 - G5 - B5 - C6)
      const notes = [523.25, 659.25, 783.99, 987.77, 1046.5];
      notes.forEach((freq, idx) => {
        this.playBellNote(ctx, freq, now + idx * 0.06, 0.36, 0.12, 2.0);
      });
      // Soft sparkling resolution shimmer
      this.playBellNote(ctx, 1318.51, now + 0.32, 0.48, 0.085, 2.0);
    }
  }

  playCountdownTick(urgent: boolean) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(urgent ? 880 : 587.33, now);
    gain.gain.setValueAtTime(urgent ? 0.1 : 0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  playCorrectAnswer(streak: number) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const pitchBoost = Math.min(4, Math.max(0, streak - 1)) * 24;
    const base = [523.25, 659.25, 783.99, 1046.5 + pitchBoost];
    base.forEach((freq, idx) => {
      this.playBellNote(ctx, freq, now + idx * 0.055, 0.34, 0.13, 2.0);
    });
    if (streak >= 3) {
      // Extra streak sparkle chime flourish
      this.playBellNote(ctx, 1318.51 + pitchBoost, now + 0.24, 0.44, 0.1, 2.0);
      this.playBellNote(ctx, 1567.98 + pitchBoost, now + 0.31, 0.5, 0.09, 2.0);
    }
  }

  playVictoryFanfare() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const sequence = [
      { freq: 523.25, t: 0.0, dur: 0.28 },
      { freq: 659.25, t: 0.09, dur: 0.28 },
      { freq: 783.99, t: 0.18, dur: 0.28 },
      { freq: 1046.5, t: 0.28, dur: 0.52 },
      { freq: 987.77, t: 0.44, dur: 0.24 },
      { freq: 1046.5, t: 0.56, dur: 0.72 },
      { freq: 1318.51, t: 0.56, dur: 0.72 },
      { freq: 1567.98, t: 0.62, dur: 0.78 },
    ];
    sequence.forEach((n) => {
      this.playBellNote(ctx, n.freq, now + n.t, n.dur, 0.12, 2.0);
    });
  }

  playWrongOrTimeout() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [175, 132].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const t = now + idx * 0.12;
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.62, t + 0.18);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.21);
    });
  }
}

interface FullDataComplianceGameProps {
  documents: FoodSafetyDoc[];
  staffName: string;
  staffPosition: string;
  staffBranch: string;
  onOpenDoc?: (doc: FoodSafetyDoc) => void;
  onExitShell?: () => void;
  isFullViewport?: boolean;
  onToggleFullViewport?: (full: boolean) => void;
}

const TOTAL_ROUND_QUESTIONS = 10;

export const FullDataComplianceGame: React.FC<FullDataComplianceGameProps> = ({
  documents,
  staffName,
  staffPosition,
  staffBranch,
  onOpenDoc,
  onExitShell,
  isFullViewport = true,
  onToggleFullViewport,
}) => {
  const sfxRef = useRef<QuizShowAudioEngine>(new QuizShowAudioEngine());

  // Build 100% Back of the House (BOH) Food Safety Question Bank from all Food Safety SOPs, Policies & BOH rules
  const questionBank = useMemo<QuizQuestionItem[]>(() => {
    const bank: QuizQuestionItem[] = [...SUPPLEMENTAL_FLOOR_QUESTIONS];

    const bohDocs = documents.filter(
      (doc) => doc.category !== 'Station Checklists' && !doc.code.includes('FOH-REC')
    );

    bohDocs.forEach((doc, docIdx) => {
      // Determine which BOH wheel slice this document belongs to
      const matchedSlice =
        WHEEL_SLICES.find(
          (s) => s.id !== 'cat-jackpot' && s.matchCategories.includes(doc.category)
        ) || WHEEL_SLICES[docIdx % (WHEEL_SLICES.length - 1)];

      // 1. Add all explicit quizQuestions from the BOH food safety document
      if (Array.isArray(doc.quizQuestions) && doc.quizQuestions.length > 0) {
        doc.quizQuestions.forEach((qq, qIdx) => {
          bank.push({
            id: `doc-q-${doc.id}-${qIdx}`,
            sliceId: matchedSlice.id,
            categoryLabel: matchedSlice.label,
            docId: doc.id,
            docCode: doc.code,
            docTitle: doc.title,
            question: qq.question,
            options: qq.options,
            answerIndex: qq.answerIndex,
            explanation: qq.explanation,
          });
        });
      }

      // 2. Also synthesize a question from quickRules[0] if the document had no quizQuestions
      if ((!doc.quizQuestions || doc.quizQuestions.length === 0) && doc.quickRules?.[0]) {
        const qr = doc.quickRules[0];
        bank.push({
          id: `doc-qr-${doc.id}`,
          sliceId: matchedSlice.id,
          categoryLabel: matchedSlice.label,
          docId: doc.id,
          docCode: doc.code,
          docTitle: doc.title,
          question: `Under ${doc.code} (${doc.title}), what is the mandatory BOH food safety requirement for "${qr.title}"?`,
          options: [
            qr.rule,
            'This step is optional during peak dining hours.',
            'Only verbal confirmation is required without logging.',
            'Defer compliance until the end-of-month inventory count.',
          ],
          answerIndex: 0,
          explanation: `${doc.code} (${doc.title}): ${qr.rule}`,
        });
      }
    });

    return bank;
  }, [documents]);

  const [shellState, setShellState] = useState<GameShellState>('TITLE_MENU');
  const shellStateRef = useRef<GameShellState>(shellState);
  shellStateRef.current = shellState;

  const [difficulty, setDifficulty] = useState<DifficultyLevel>('medium');
  const difficultyConfig = DIFFICULTY_CONFIG[difficulty];
  const difficultyConfigRef = useRef<DifficultyConfig>(difficultyConfig);
  difficultyConfigRef.current = difficultyConfig;

  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [codexOpen, setCodexOpen] = useState<boolean>(false);
  const [isSpinning, setIsSpinning] = useState<boolean>(false);

  // Game Session State
  const [score, setScore] = useState<number>(0);
  const [highScore, setHighScore] = useState<number>(() => {
    try {
      return Number(localStorage.getItem('ikqa_spinquiz_highscore') || 0);
    } catch {
      return 0;
    }
  });
  const [lives, setLives] = useState<number>(3);
  const [streak, setStreak] = useState<number>(0);
  const [maxStreak, setMaxStreak] = useState<number>(0);
  const [questionNumber, setQuestionNumber] = useState<number>(0);
  const [correctCount, setCorrectCount] = useState<number>(0);
  const [masteredCodes, setMasteredCodes] = useState<string[]>([]);

  // Active Wheel Landed Category & Pop-Up Quiz State
  const [landedSlice, setLandedSlice] = useState<WheelCategorySlice | null>(null);
  const [activeQuestion, setActiveQuestion] = useState<QuizQuestionItem | null>(null);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [answerOutcome, setAnswerOutcome] = useState<'correct' | 'wrong' | 'timeout' | null>(null);
  const [lastEarnedPoints, setLastEarnedPoints] = useState<number>(0);
  const [timeLeft, setTimeLeft] = useState<number>(DIFFICULTY_CONFIG.medium.timerSeconds);
  const lastCountdownBeepSecRef = useRef<number>(-1);

  const usedQuestionIdsRef = useRef<Set<string>>(new Set());
  const brandLogoImgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const img = new Image();
    img.src = BRAND_LOGO_URL;
    img.onload = () => {
      brandLogoImgRef.current = img;
    };
  }, []);

  // Difficulty-Scaled Countdown Timer while Pop-Up Food Safety Question is Active
  useEffect(() => {
    if (shellState !== 'QUIZ_POPUP' || !activeQuestion || answerOutcome !== null || codexOpen) {
      return;
    }

    let animId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min((now - lastTs) / 1000, 0.1);
      lastTs = now;

      setTimeLeft((prev) => {
        const next = Math.max(0, prev - dt);
        const ceilSec = Math.ceil(next);
        if (ceilSec > 0 && ceilSec <= 5 && ceilSec !== lastCountdownBeepSecRef.current) {
          lastCountdownBeepSecRef.current = ceilSec;
          sfxRef.current.playCountdownTick(ceilSec <= 3);
        }
        if (next <= 0) {
          setStreak(0);
          setLastEarnedPoints(0);
          setAnswerOutcome('timeout');
          setLives((l) => Math.max(0, l - 1));
          wheelSimRef.current.shakeIntensity = 12;
          sfxRef.current.playWrongOrTimeout();
          return 0;
        }
        return next;
      });

      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animId);
  }, [shellState, activeQuestion, answerOutcome, codexOpen]);

  // Canvas & 60fps Wheel Physics + Sound-Reactive Animation Simulation Ref
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wheelSimRef = useRef({
    angle: 0, // current wheel angle in radians
    angularVelocity: 0.28, // slow ambient rotation on title screen, high when spinning
    isSpinning: false,
    flapperAngle: 0, // top pointer deflection angle
    flapperVelocity: 0,
    lastSliceIdx: -1,
    shakeIntensity: 0,
    hitstopTimer: 0,
    highlightedSliceIdx: -1,
    // Sound-wave visual telemetry
    soundEnergy: 0, // 0..1 spikes on launch, peg clicks, and chimes
    chimeCelebrationTimer: 0, // >0 triggers golden sunbeams & marquee chime chase
    chimeAccentColor: '#fbbf24',
    marqueePhase: 0,
    eqBars: Array.from({ length: 32 }, () => 0),
    soundRipples: Array.from({ length: 24 }, (): SoundRipple => ({
      active: false,
      x: 0,
      y: 0,
      radius: 10,
      maxRadius: 120,
      life: 0,
      maxLife: 0.6,
      color: '#fbbf24',
      lineWidth: 2,
      arcOnly: false,
    })),
    chimeBanner: {
      active: false,
      text: '',
      x: 0,
      y: 0,
      vy: -36,
      life: 0,
      maxLife: 1.1,
      color: '#fde047',
    } as FloatingChimeBanner,
    particles: Array.from({ length: 180 }, (): Particle => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 1,
      size: 4,
      color: '#fbbf24',
      shape: 'dot',
      rotation: 0,
      vRot: 0,
    })),
  });

  const spawnSoundRipple = useCallback(
    (
      x: number,
      y: number,
      startRadius: number,
      maxRadius: number,
      color: string,
      maxLife = 0.55,
      lineWidth = 3,
      arcOnly = false
    ) => {
      const pool = wheelSimRef.current.soundRipples;
      for (let i = 0; i < pool.length; i++) {
        if (!pool[i].active) {
          pool[i].active = true;
          pool[i].x = x;
          pool[i].y = y;
          pool[i].radius = startRadius;
          pool[i].maxRadius = maxRadius;
          pool[i].life = 0;
          pool[i].maxLife = maxLife;
          pool[i].color = color;
          pool[i].lineWidth = lineWidth;
          pool[i].arcOnly = arcOnly;
          break;
        }
      }
    },
    []
  );

  const spawnCanvasBurst = useCallback(
    (
      x: number,
      y: number,
      color: string,
      count: number,
      speedScale = 1,
      celebratory = false
    ) => {
      const pool = wheelSimRef.current.particles;
      const palette = celebratory
        ? [color, '#fde047', '#ffffff', '#34d399', '#fb923c']
        : [color, '#fde047', '#ffffff'];
      let spawned = 0;
      for (let i = 0; i < pool.length && spawned < count; i++) {
        if (!pool[i].active) {
          const angle = (Math.PI * 2 * spawned) / count + (Math.random() - 0.5) * 0.45;
          const speed = (85 + Math.random() * 210) * speedScale;
          pool[i].active = true;
          pool[i].x = x;
          pool[i].y = y;
          pool[i].vx = Math.cos(angle) * speed;
          pool[i].vy = Math.sin(angle) * speed - (celebratory ? 45 : 0);
          pool[i].life = 0;
          pool[i].maxLife = (celebratory ? 0.65 : 0.42) + Math.random() * 0.48;
          pool[i].size = (celebratory ? 4.5 : 3) + Math.random() * 4.5;
          pool[i].color = palette[spawned % palette.length];
          pool[i].shape = celebratory
            ? spawned % 3 === 0
              ? 'star'
              : spawned % 2 === 0
              ? 'ribbon'
              : 'dot'
            : 'dot';
          pool[i].rotation = Math.random() * Math.PI * 2;
          pool[i].vRot = (Math.random() - 0.5) * 10;
          spawned++;
        }
      }
    },
    []
  );

  // Select a non-repeating question matching the landed wheel slice
  const pickQuestionForSlice = useCallback(
    (slice: WheelCategorySlice): QuizQuestionItem => {
      const candidates =
        slice.id === 'cat-jackpot'
          ? questionBank
          : questionBank.filter((q) => q.sliceId === slice.id);
      const pool = candidates.length > 0 ? candidates : questionBank;

      const unused = pool.filter((q) => !usedQuestionIdsRef.current.has(q.id));
      const finalPool = unused.length > 0 ? unused : pool;
      const picked = finalPool[Math.floor(Math.random() * finalPool.length)];
      usedQuestionIdsRef.current.add(picked.id);
      return picked;
    },
    [questionBank]
  );

  // Trigger a Physics Spin of the Category Wheel with Kinetic Whoosh Audio & Launch Ripple
  const triggerWheelSpin = useCallback(() => {
    const w = wheelSimRef.current;
    if (w.isSpinning) return;

    setLandedSlice(null);
    setActiveQuestion(null);
    setSelectedOption(null);
    setAnswerOutcome(null);
    setIsSpinning(true);
    setShellState('WHEEL_STAGE');

    // Give the wheel a strong randomized angular impulse (15 to 23 rad/s)
    w.isSpinning = true;
    w.highlightedSliceIdx = -1;
    w.chimeCelebrationTimer = 0;
    w.angularVelocity = 15 + Math.random() * 8;
    w.soundEnergy = 1;

    sfxRef.current.playSpinLaunchWhoosh();

    const canvas = canvasRef.current;
    if (canvas) {
      const cx = canvas.clientWidth * 0.5;
      const cy = canvas.clientHeight * 0.51;
      const radius = Math.min(canvas.clientWidth * 0.36, canvas.clientHeight * 0.37, 255);
      spawnSoundRipple(cx, cy, radius * 0.3, radius + 95, '#fbbf24', 0.52, 3.5);
      spawnSoundRipple(cx, cy, radius * 0.65, radius + 130, '#38bdf8', 0.62, 2);
      spawnCanvasBurst(cx, cy, '#fbbf24', 18, 0.9, false);
    }
  }, [spawnCanvasBurst, spawnSoundRipple]);

  // Start a new 10-question Training Assessment Run
  const startNewGameRun = useCallback(() => {
    usedQuestionIdsRef.current.clear();
    setScore(0);
    setLives(3);
    setStreak(0);
    setMaxStreak(0);
    setQuestionNumber(0);
    setCorrectCount(0);
    setMasteredCodes([]);
    setLandedSlice(null);
    setActiveQuestion(null);
    setSelectedOption(null);
    setAnswerOutcome(null);
    setTimeLeft(difficultyConfigRef.current.timerSeconds);
    lastCountdownBeepSecRef.current = -1;
    wheelSimRef.current.isSpinning = false;
    wheelSimRef.current.angularVelocity = 0.25;
    wheelSimRef.current.chimeCelebrationTimer = 0;
    setShellState('WHEEL_STAGE');
  }, []);

  // Handle when the wheel finishes spinning and locks onto a category slice
  const handleWheelStoppedOnSlice = useCallback(
    (sliceIndex: number, canvasW: number, canvasH: number) => {
      const slice = WHEEL_SLICES[sliceIndex] || WHEEL_SLICES[0];
      const isJackpot = slice.id === 'cat-jackpot';
      const w = wheelSimRef.current;
      w.isSpinning = false;
      w.highlightedSliceIdx = sliceIndex;
      w.hitstopTimer = 0.06;
      w.shakeIntensity = isJackpot ? 13 : 8;
      w.soundEnergy = 1;
      w.chimeCelebrationTimer = isJackpot ? 1.45 : 1.15;
      w.chimeAccentColor = slice.accentColor;

      const cx = canvasW * 0.5;
      const cy = canvasH * 0.51;
      const radius = Math.min(canvasW * 0.36, canvasH * 0.37, 255);

      // Floating celebratory chime callout above the pointer
      w.chimeBanner = {
        active: true,
        text: isJackpot ? '★ 2X JACKPOT CHIME! ★' : `♪ ${slice.shortTitle.toUpperCase()} ♪`,
        x: cx,
        y: Math.max(82, cy - radius - 34),
        vy: -24,
        life: 0,
        maxLife: 1.05,
        color: isJackpot ? '#fde047' : slice.accentColor,
      };

      setIsSpinning(false);
      setLandedSlice(slice);

      // Celebratory bell chime arpeggio + staggered acoustic shockwave rings & confetti ribbons
      sfxRef.current.playCategoryLocked(isJackpot);
      spawnSoundRipple(cx, cy, radius * 0.25, radius + 125, slice.accentColor, 0.72, 4.5);
      spawnSoundRipple(cx, cy, radius * 0.55, radius + 165, '#fde047', 0.88, 3);
      spawnSoundRipple(cx, cy - radius - 14, 10, 95, '#ffffff', 0.55, 2.5, true);
      spawnCanvasBurst(cx, cy, slice.accentColor, isJackpot ? 64 : 44, isJackpot ? 1.45 : 1.25, true);

      const q = pickQuestionForSlice(slice);
      // Open the Pop-Up Assessment after an 850ms celebratory chime beat
      setTimeout(() => {
        if (shellStateRef.current !== 'WHEEL_STAGE') return;
        setActiveQuestion(q);
        setSelectedOption(null);
        setAnswerOutcome(null);
        setTimeLeft(difficultyConfigRef.current.timerSeconds);
        lastCountdownBeepSecRef.current = -1;
        setQuestionNumber((prev) => prev + 1);
        setShellState('QUIZ_POPUP');
      }, 850);
    },
    [pickQuestionForSlice, spawnCanvasBurst, spawnSoundRipple]
  );

  // Submit an Answer in the Pop-Up Assessment
  const handleSelectQuizOption = useCallback(
    (optionIdx: number) => {
      if (!activeQuestion || answerOutcome !== null) return;

      setSelectedOption(optionIdx);
      const isCorrect = optionIdx === activeQuestion.answerIndex;
      const sliceMult = landedSlice?.multiplier || 1;
      const diffCfg = difficultyConfigRef.current;

      if (isCorrect) {
        const nextStreak = streak + 1;
        setStreak(nextStreak);
        if (nextStreak > maxStreak) setMaxStreak(nextStreak);
        setCorrectCount((c) => c + 1);

        const speedBonus = Math.round((timeLeft / diffCfg.timerSeconds) * 150);
        const streakBonus = Math.min(300, (nextStreak - 1) * 50);
        const earned = Math.round((350 + speedBonus + streakBonus) * diffCfg.pointMultiplier * sliceMult);

        setLastEarnedPoints(earned);
        setAnswerOutcome('correct');
        sfxRef.current.playCorrectAnswer(nextStreak);

        setScore((prev) => {
          const next = prev + earned;
          if (next > highScore) {
            setHighScore(next);
            try {
              localStorage.setItem('ikqa_spinquiz_highscore', String(next));
            } catch {
              // ignore
            }
          }
          return next;
        });

        setMasteredCodes((prev) =>
          prev.includes(activeQuestion.docCode) ? prev : [...prev, activeQuestion.docCode]
        );

        const canvas = canvasRef.current;
        if (canvas) {
          const cx = canvas.clientWidth * 0.5;
          const cy = canvas.clientHeight * 0.51;
          wheelSimRef.current.soundEnergy = 1;
          wheelSimRef.current.chimeCelebrationTimer = 1.0;
          wheelSimRef.current.chimeAccentColor = '#34d399';
          spawnSoundRipple(cx, cy, 40, Math.min(cx, cy) * 0.95, '#34d399', 0.75, 4);
          spawnSoundRipple(cx, cy, 80, Math.min(cx, cy) * 1.1, '#fde047', 0.9, 2.5);
          spawnCanvasBurst(cx, cy, '#34d399', 54, 1.4, true);
        }
      } else {
        setStreak(0);
        setLastEarnedPoints(0);
        setAnswerOutcome('wrong');
        setLives((prev) => Math.max(0, prev - 1));
        wheelSimRef.current.shakeIntensity = 12;
        sfxRef.current.playWrongOrTimeout();
      }
    },
    [
      activeQuestion,
      answerOutcome,
      highScore,
      landedSlice,
      maxStreak,
      spawnCanvasBurst,
      spawnSoundRipple,
      streak,
      timeLeft,
    ]
  );

  // Proceed after answering a Pop-Up Quiz question
  const handleProceedAfterQuiz = useCallback(() => {
    if (lives <= 0) {
      setShellState('GAME_OVER');
      return;
    }
    if (questionNumber >= TOTAL_ROUND_QUESTIONS) {
      sfxRef.current.playVictoryFanfare();
      const canvas = canvasRef.current;
      if (canvas) {
        const cx = canvas.clientWidth * 0.5;
        const cy = canvas.clientHeight * 0.51;
        wheelSimRef.current.chimeCelebrationTimer = 2.0;
        wheelSimRef.current.chimeAccentColor = '#fde047';
        spawnSoundRipple(cx, cy, 40, Math.max(cx, cy) * 0.9, '#fde047', 1.0, 4.5);
        spawnCanvasBurst(cx, cy, '#fde047', 85, 1.6, true);
      }
      setShellState('VICTORY');
      return;
    }
    setActiveQuestion(null);
    setSelectedOption(null);
    setAnswerOutcome(null);
    setShellState('WHEEL_STAGE');
  }, [lives, questionNumber, spawnCanvasBurst, spawnSoundRipple]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      sfxRef.current.muted = next;
      return next;
    });
  }, []);

  // Keyboard Controls (Enter / Space to Start & Spin, 1-4 to Answer Pop-Up Quiz, Esc to Pause, M to Mute)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();

      if (key === 'm') {
        toggleMute();
        return;
      }

      if (e.key === 'Tab') {
        e.preventDefault();
        setCodexOpen((p) => !p);
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        if (codexOpen) {
          setCodexOpen(false);
          return;
        }
        if (shellState === 'WHEEL_STAGE') {
          setShellState('PAUSED');
        } else if (shellState === 'PAUSED') {
          setShellState('WHEEL_STAGE');
        }
        return;
      }

      if (codexOpen) return;

      if (shellState === 'TITLE_MENU') {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          startNewGameRun();
        }
        return;
      }

      if (shellState === 'WHEEL_STAGE') {
        if ((e.key === 'Enter' || e.key === ' ') && !isSpinning) {
          e.preventDefault();
          triggerWheelSpin();
        }
        return;
      }

      if (shellState === 'QUIZ_POPUP') {
        if (answerOutcome === null) {
          if (['1', '2', '3', '4'].includes(key)) {
            e.preventDefault();
            const idx = Number(key) - 1;
            if (activeQuestion && idx < activeQuestion.options.length) {
              handleSelectQuizOption(idx);
            }
          }
        } else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleProceedAfterQuiz();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    activeQuestion,
    answerOutcome,
    codexOpen,
    handleProceedAfterQuiz,
    handleSelectQuizOption,
    isSpinning,
    shellState,
    startNewGameRun,
    toggleMute,
    triggerWheelSpin,
  ]);

  // Isolated 60fps Canvas Loop for the Spin-the-Wheel Arena
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let lastTime = performance.now();

    const handleResize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    handleResize();
    window.addEventListener('resize', handleResize);

    const numSlices = WHEEL_SLICES.length;
    const sliceArc = (Math.PI * 2) / numSlices;

    const renderFrame = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
      lastTime = now;

      const width = canvas.clientWidth || 1280;
      const height = canvas.clientHeight || 720;
      const cx = width * 0.5;
      const cy = height * 0.51;
      const radius = Math.min(width * 0.36, height * 0.37, 255);
      const w = wheelSimRef.current;

      // 1. Update Wheel Physics & Sound-Reactive Telemetry
      if (w.hitstopTimer > 0) {
        w.hitstopTimer = Math.max(0, w.hitstopTimer - dt);
      } else {
        if (shellStateRef.current === 'TITLE_MENU') {
          w.angle = (w.angle + 0.32 * dt) % (Math.PI * 2);
          w.marqueePhase += dt * 3.5;
        } else if (w.isSpinning) {
          w.angle = (w.angle + w.angularVelocity * dt) % (Math.PI * 2);
          w.marqueePhase += dt * (4 + w.angularVelocity * 1.4);
          // Smooth exponential friction deceleration
          w.angularVelocity *= Math.pow(0.26, dt);
          if (w.angularVelocity < 1.8) {
            w.angularVelocity = Math.max(0, w.angularVelocity - 1.15 * dt);
          }

          // Top pointer is at -Math.PI / 2 (12 o'clock). Compute which slice is currently under the pointer:
          const pointerAngle = (Math.PI * 1.5 - w.angle + Math.PI * 4) % (Math.PI * 2);
          const currentSliceIdx = Math.floor(pointerAngle / sliceArc) % numSlices;

          if (currentSliceIdx !== w.lastSliceIdx) {
            w.lastSliceIdx = currentSliceIdx;
            const speedRatio = Math.min(1, w.angularVelocity / 16);
            // Deflect the top pointer flapper, spike sound energy, emit peg-click acoustic ripple & brass sparks
            w.flapperAngle = -0.62;
            w.soundEnergy = Math.min(1, Math.max(w.soundEnergy, 0.55 + speedRatio * 0.45));
            sfxRef.current.playWheelPegTick(speedRatio);

            const hitY = cy - radius - 10;
            spawnSoundRipple(
              cx,
              hitY,
              8,
              52 + speedRatio * 36,
              WHEEL_SLICES[currentSliceIdx]?.accentColor || '#fde047',
              0.34,
              2.2,
              true
            );
            spawnCanvasBurst(cx, hitY, '#fde047', 4, 0.55 + speedRatio * 0.4, false);
          }

          if (w.angularVelocity <= 0.03) {
            w.angularVelocity = 0;
            handleWheelStoppedOnSlice(currentSliceIdx, width, height);
          }
        } else {
          w.marqueePhase += dt * (w.chimeCelebrationTimer > 0 ? 18 : 2.5);
        }
      }

      // Decay sound energy & celebration timer
      w.soundEnergy = Math.max(0, w.soundEnergy - dt * (w.isSpinning ? 2.4 : 1.7));
      if (w.chimeCelebrationTimer > 0) {
        w.chimeCelebrationTimer = Math.max(0, w.chimeCelebrationTimer - dt);
      }

      // Update 32 radial sound-wave equalizer bars
      const eqCount = w.eqBars.length;
      for (let i = 0; i < eqCount; i++) {
        const wave =
          Math.sin(now * 0.015 + i * 0.65) * 0.45 +
          Math.cos(now * 0.024 - i * 0.4) * 0.35 +
          0.5;
        const speedBoost = w.isSpinning ? Math.min(1, w.angularVelocity / 14) * 0.55 : 0;
        const chimeBoost = w.chimeCelebrationTimer > 0 ? Math.min(1, w.chimeCelebrationTimer) * 0.85 : 0;
        const target = Math.min(1, (w.soundEnergy * 0.85 + speedBoost + chimeBoost) * Math.max(0.18, wave));
        w.eqBars[i] += (target - w.eqBars[i]) * Math.min(1, dt * 16);
      }

      // Spring-return the top pointer flapper
      const flapperSpring = -w.flapperAngle * 180;
      w.flapperVelocity = (w.flapperVelocity + flapperSpring * dt) * Math.pow(0.04, dt);
      w.flapperAngle += w.flapperVelocity * dt;

      // Decay camera shake
      if (w.shakeIntensity > 0) {
        w.shakeIntensity = Math.max(0, w.shakeIntensity - dt * 30);
      }

      // Update expanding sound ripples
      for (const r of w.soundRipples) {
        if (!r.active) continue;
        r.life += dt;
        if (r.life >= r.maxLife) {
          r.active = false;
          continue;
        }
        const t = r.life / r.maxLife;
        // Smooth ease-out expansion
        const eased = 1 - Math.pow(1 - t, 3);
        r.radius = r.radius + (r.maxRadius - r.radius) * Math.min(1, dt * 7 + eased * 0.08);
      }

      // Update floating celebratory chime banner
      if (w.chimeBanner.active) {
        w.chimeBanner.life += dt;
        w.chimeBanner.y += w.chimeBanner.vy * dt;
        if (w.chimeBanner.life >= w.chimeBanner.maxLife) {
          w.chimeBanner.active = false;
        }
      }

      // Update particles (dots, confetti ribbons, and stars)
      for (const p of w.particles) {
        if (!p.active) continue;
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.active = false;
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += (p.shape === 'ribbon' ? 145 : 120) * dt;
        p.vx *= 0.96;
        p.rotation += p.vRot * dt;
      }

      // =======================================================================
      // 2. DRAW STUDIO BACKGROUND, SOUND-WAVE HALO & SPIN-THE-WHEEL CENTERPIECE
      // =======================================================================
      ctx.save();
      if (w.shakeIntensity > 0) {
        ctx.translate(
          (Math.random() - 0.5) * w.shakeIntensity * 2,
          (Math.random() - 0.5) * w.shakeIntensity * 2
        );
      }

      // Deep Culinary Stage Background
      ctx.fillStyle = '#040814';
      ctx.fillRect(-20, -20, width + 40, height + 40);

      // Dynamic radial stage spotlight behind wheel (brightens during spin & chimes)
      const maxDim = Math.max(width, height);
      const spotlightAlpha = 0.22 + w.soundEnergy * 0.14 + (w.chimeCelebrationTimer > 0 ? 0.16 : 0);
      const bgGrad = ctx.createRadialGradient(cx, cy, 20, cx, cy, maxDim * 0.62);
      bgGrad.addColorStop(
        0,
        w.chimeCelebrationTimer > 0
          ? `rgba(245, 158, 11, ${Math.min(0.45, spotlightAlpha)})`
          : `rgba(185, 28, 28, ${Math.min(0.38, spotlightAlpha)})`
      );
      bgGrad.addColorStop(0.5, 'rgba(15, 23, 42, 0.62)');
      bgGrad.addColorStop(1, 'rgba(2, 6, 23, 1)');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Celebratory rotating golden sunbeam rays when chime rings on lock-in / correct / victory
      if (w.chimeCelebrationTimer > 0) {
        const rayAlpha = Math.min(0.28, w.chimeCelebrationTimer * 0.24);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(now * 0.0008);
        const rayCount = 12;
        for (let i = 0; i < rayCount; i++) {
          const a = (Math.PI * 2 * i) / rayCount;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.arc(0, 0, radius + 165, a, a + Math.PI / rayCount);
          ctx.closePath();
          ctx.fillStyle = i % 2 === 0 ? w.chimeAccentColor : '#fde047';
          ctx.globalAlpha = rayAlpha;
          ctx.fill();
        }
        ctx.restore();
        ctx.globalAlpha = 1;
      }

      // Draw Radial Sound-Wave Equalizer Ring around the wheel (reacts to spin & chimes)
      ctx.save();
      ctx.translate(cx, cy);
      for (let i = 0; i < eqCount; i++) {
        const barVal = w.eqBars[i];
        if (barVal < 0.03) continue;
        const barAngle = (Math.PI * 2 * i) / eqCount - Math.PI / 2;
        const innerR = radius + 24;
        const barLen = 6 + barVal * 34;
        const x1 = Math.cos(barAngle) * innerR;
        const y1 = Math.sin(barAngle) * innerR;
        const x2 = Math.cos(barAngle) * (innerR + barLen);
        const y2 = Math.sin(barAngle) * (innerR + barLen);

        ctx.strokeStyle =
          w.chimeCelebrationTimer > 0
            ? i % 2 === 0
              ? '#fde047'
              : w.chimeAccentColor
            : i % 2 === 0
            ? '#fbbf24'
            : '#38bdf8';
        ctx.globalAlpha = Math.min(0.92, 0.22 + barVal * 0.72);
        ctx.lineWidth = 3.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // Kinetic Spin Speed Streaks curving around the rim when spinning fast
      if (w.isSpinning && w.angularVelocity > 3.2) {
        const streakStrength = Math.min(1, (w.angularVelocity - 3.2) / 14);
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2.5;
        ctx.lineCap = 'round';
        for (let i = 0; i < 4; i++) {
          const baseA = w.angle * 1.4 + (i * Math.PI) / 2;
          ctx.globalAlpha = streakStrength * 0.55;
          ctx.beginPath();
          ctx.arc(0, 0, radius + 28 + (i % 2) * 8, baseA, baseA + 0.45 * streakStrength + 0.12);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }

      // Drop shadow under wheel
      ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
      ctx.beginPath();
      ctx.arc(0, 10, radius + 22, 0, Math.PI * 2);
      ctx.fill();

      // Outer metallic casing
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = w.chimeCelebrationTimer > 0 ? '#fde047' : '#f59e0b';
      ctx.lineWidth = w.chimeCelebrationTimer > 0 ? 6 : 5;
      ctx.beginPath();
      ctx.arc(0, 0, radius + 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 24 Chasing LED Marquee Rim Bulbs (chase with spin speed & sparkle on chime)
      const bulbCount = 24;
      const activeIndex = Math.floor(w.marqueePhase) % bulbCount;
      for (let i = 0; i < bulbCount; i++) {
        const bAngle = (Math.PI * 2 * i) / bulbCount;
        const bx = Math.cos(bAngle) * (radius + 11);
        const by = Math.sin(bAngle) * (radius + 11);
        const isChimeFlash =
          w.chimeCelebrationTimer > 0 && (i + Math.floor(w.marqueePhase)) % 2 === 0;
        const isChaseLit =
          i === activeIndex ||
          i === (activeIndex + 8) % bulbCount ||
          i === (activeIndex + 16) % bulbCount;

        ctx.beginPath();
        ctx.arc(bx, by, isChimeFlash || isChaseLit ? 3.4 : 2.3, 0, Math.PI * 2);
        ctx.fillStyle = isChimeFlash
          ? '#ffffff'
          : isChaseLit
          ? '#fde047'
          : 'rgba(251, 191, 36, 0.3)';
        ctx.fill();
      }

      // Rotate canvas by current wheel angle
      ctx.rotate(w.angle);

      // Draw 8 Category Slices
      for (let i = 0; i < numSlices; i++) {
        const slice = WHEEL_SLICES[i];
        const startAngle = i * sliceArc;
        const endAngle = startAngle + sliceArc;
        const isHighlighted = w.highlightedSliceIdx === i && !w.isSpinning;

        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, radius, startAngle, endAngle);
        ctx.closePath();

        const sliceGrad = ctx.createRadialGradient(0, 0, radius * 0.15, 0, 0, radius);
        sliceGrad.addColorStop(0, slice.darkColor);
        sliceGrad.addColorStop(1, isHighlighted ? slice.accentColor : slice.color);
        ctx.fillStyle = sliceGrad;
        ctx.fill();

        ctx.strokeStyle = isHighlighted ? '#ffffff' : '#0f172a';
        ctx.lineWidth = isHighlighted ? 4 : 2;
        ctx.stroke();

        // Slice Label & Document Codes along the radial spoke
        ctx.save();
        ctx.rotate(startAngle + sliceArc * 0.5);
        ctx.textAlign = 'right';

        ctx.fillStyle = '#ffffff';
        ctx.font = `800 ${Math.max(11, Math.round(radius * 0.056))}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillText(slice.shortTitle, radius - 18, -4);

        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.font = `600 ${Math.max(9, Math.round(radius * 0.042))}px "JetBrains Mono", monospace`;
        ctx.fillText(slice.subCode, radius - 18, 12);
        ctx.restore();
      }

      // Draw Brass Pegs on the Rim between slices
      for (let i = 0; i < numSlices; i++) {
        const pegAngle = i * sliceArc;
        const px = Math.cos(pegAngle) * (radius + 6);
        const py = Math.sin(pegAngle) * (radius + 6);
        ctx.fillStyle = '#fde047';
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px, py, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Center Hub Medallion (stays upright with official Jiangnan Hotpot Logo inside a gold corporate bezel)
      ctx.save();
      ctx.rotate(-w.angle);
      const hubScale = 1 + w.soundEnergy * 0.055;
      const hubR = radius * 0.23 * hubScale;

      // Outer brushed gold bezel
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = w.chimeCelebrationTimer > 0 ? '#fef08a' : '#f59e0b';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(0, 0, hubR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const logoImg = brandLogoImgRef.current;
      if (logoImg && logoImg.complete && logoImg.naturalWidth > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, hubR - 3, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(logoImg, -(hubR - 3), -(hubR - 3), (hubR - 3) * 2, (hubR - 3) * 2);
        ctx.restore();

        // Subtle inner gold ring over logo edge
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.75)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, hubR - 3, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#991b1b';
        ctx.beginPath();
        ctx.arc(0, 0, hubR - 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `800 ${Math.max(11, Math.round(radius * 0.055))}px "JetBrains Mono", monospace`;
        ctx.fillText(w.isSpinning ? 'SPINNING' : 'BOH QA', 0, 0);
      }
      ctx.restore();

      ctx.restore();

      // Render Expanding Acoustic Sound-Wave Ripples
      for (const r of w.soundRipples) {
        if (!r.active) continue;
        const alpha = Math.max(0, 1 - r.life / r.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha * 0.85;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = Math.max(1, r.lineWidth * alpha);
        ctx.beginPath();
        if (r.arcOnly) {
          ctx.arc(r.x, r.y, r.radius, Math.PI * 1.15, Math.PI * 1.85);
        } else {
          ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
        }
        ctx.stroke();
        ctx.restore();
      }

      // Draw Top 12-o'clock Deflecting Pointer Flapper
      ctx.save();
      ctx.translate(cx, cy - radius - 18);
      ctx.rotate(w.flapperAngle);

      ctx.fillStyle = w.chimeCelebrationTimer > 0 ? '#fde047' : '#f59e0b';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-14, -14);
      ctx.lineTo(14, -14);
      ctx.lineTo(0, 22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#78350f';
      ctx.beginPath();
      ctx.arc(0, -6, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Render Pooled Confetti Ribbons, Stars & Spark Particles
      for (const p of w.particles) {
        if (!p.active) continue;
        const alpha = Math.max(0, 1 - p.life / p.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        if (p.shape === 'ribbon') {
          ctx.fillRect(-p.size * 1.1, -p.size * 0.45, p.size * 2.2, p.size * 0.9);
        } else if (p.shape === 'star') {
          ctx.beginPath();
          for (let s = 0; s < 5; s++) {
            const outerA = (s * Math.PI * 2) / 5 - Math.PI / 2;
            const innerA = outerA + Math.PI / 5;
            if (s === 0) {
              ctx.moveTo(Math.cos(outerA) * p.size * 1.35, Math.sin(outerA) * p.size * 1.35);
            } else {
              ctx.lineTo(Math.cos(outerA) * p.size * 1.35, Math.sin(outerA) * p.size * 1.35);
            }
            ctx.lineTo(Math.cos(innerA) * p.size * 0.55, Math.sin(innerA) * p.size * 0.55);
          }
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Render Floating Celebratory Chime Callout Banner
      if (w.chimeBanner.active) {
        const t = w.chimeBanner.life / w.chimeBanner.maxLife;
        const alpha = t < 0.15 ? t / 0.15 : Math.max(0, 1 - (t - 0.15) / 0.85);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '800 16px "JetBrains Mono", monospace';
        ctx.strokeStyle = 'rgba(2, 6, 23, 0.9)';
        ctx.lineWidth = 4;
        ctx.strokeText(w.chimeBanner.text, w.chimeBanner.x, w.chimeBanner.y);
        ctx.fillStyle = w.chimeBanner.color;
        ctx.fillText(w.chimeBanner.text, w.chimeBanner.x, w.chimeBanner.y);
        ctx.restore();
      }

      ctx.restore();
      animId = requestAnimationFrame(renderFrame);
    };

    animId = requestAnimationFrame(renderFrame);
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
    };
  }, [handleWheelStoppedOnSlice, spawnCanvasBurst, spawnSoundRipple]);

  const shellContainerClass = isFullViewport
    ? 'fixed inset-0 z-50 w-screen h-screen bg-slate-950 overflow-hidden select-none'
    : 'relative w-full h-[660px] rounded-2xl bg-slate-950 border border-slate-800 overflow-hidden select-none';

  return (
    <div className={shellContainerClass}>
      {/* =====================================================================
          ISOLATED 60FPS SPIN-THE-WHEEL CANVAS
         ===================================================================== */}
      <div className="absolute inset-0 w-full h-full">
        <canvas
          ref={canvasRef}
          onClick={() => {
            if (shellState === 'WHEEL_STAGE' && !isSpinning) {
              triggerWheelSpin();
            }
          }}
          className={`block w-full h-full ${
            shellState === 'WHEEL_STAGE' && !isSpinning ? 'cursor-pointer' : 'cursor-default'
          }`}
        />
      </div>

      {/* =====================================================================
          PERIMETER FORMAL TRAINING HUD (>=85% UNOBSTRUCTED, NO BACKDROP-FILTER)
         ===================================================================== */}
      {(shellState === 'WHEEL_STAGE' || shellState === 'QUIZ_POPUP') && (
        <div className="absolute inset-0 pointer-events-none flex flex-col justify-between p-3 sm:p-5">
          {/* Top Perimeter Corporate Status Row */}
          <div className="flex flex-wrap items-start justify-between gap-2">
            {/* Left Brand & Assessment Metrics Bar */}
            <div className="pointer-events-auto flex flex-wrap items-center gap-3 bg-slate-950/95 border border-slate-700/80 rounded-xl px-3.5 py-2 shadow-xl">
              <div className="flex items-center gap-2.5 pr-1">
                <img
                  src={BRAND_LOGO_URL}
                  alt="Jiangnan Hotpot Logo"
                  className="w-8 h-8 rounded-lg object-cover ring-1 ring-amber-500/60 bg-slate-900 shrink-0"
                />
                <div className="hidden md:block leading-tight">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-400">
                    Jiangnan Hotpot
                  </div>
                  <div className="text-xs font-bold text-slate-100">
                    BOH Food Safety QA
                  </div>
                </div>
              </div>

              <span className="hidden md:inline text-slate-700" aria-hidden="true">|</span>

              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                  Difficulty Tier
                </div>
                <div className={`text-xs sm:text-sm font-bold font-mono tabular-nums ${difficultyConfig.accentText}`}>
                  {difficultyConfig.label.toUpperCase()} · {difficultyConfig.timerSeconds}s · {difficultyConfig.multiplierLabel}
                </div>
              </div>

              <span className="text-slate-700" aria-hidden="true">|</span>

              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                  Assessment
                </div>
                <div className="text-xs sm:text-sm font-bold text-white font-mono tabular-nums">
                  {Math.min(questionNumber + (shellState === 'WHEEL_STAGE' ? 1 : 0), TOTAL_ROUND_QUESTIONS)}/{TOTAL_ROUND_QUESTIONS} · {score} PTS
                </div>
              </div>

              <span className="text-slate-700" aria-hidden="true">|</span>

              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                  Compliance Lives
                </div>
                <div className="text-xs sm:text-sm font-bold font-mono tabular-nums text-rose-400">
                  {lives}/3 · {lives >= 2 ? 'PASSING' : 'AT RISK'}
                </div>
              </div>

              <span className="hidden sm:inline text-slate-700" aria-hidden="true">|</span>

              <div className="hidden sm:block">
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                  Streak
                </div>
                <div className="text-xs sm:text-sm font-bold font-mono tabular-nums text-amber-400">
                  {streak}x
                </div>
              </div>
            </div>

            {/* Right Controls Cluster */}
            <div className="pointer-events-auto flex items-center gap-1.5 bg-slate-950/95 border border-slate-700/80 rounded-xl p-1.5 shadow-xl">
              <button
                type="button"
                onClick={() => setCodexOpen((p) => !p)}
                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                SOP Reference ({questionBank.length} Qs)
              </button>
              <button
                type="button"
                onClick={toggleMute}
                aria-label={isMuted ? 'Unmute spin and chime audio' : 'Mute spin and chime audio'}
                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-2"
              >
                <span className="inline-flex items-end gap-[2px] h-3" aria-hidden="true">
                  <span
                    className={`w-[2.5px] rounded-full transition-all duration-150 ${
                      isMuted
                        ? 'h-1 bg-slate-600'
                        : isSpinning || landedSlice
                        ? 'h-3 bg-amber-400'
                        : 'h-1.5 bg-emerald-400'
                    }`}
                  />
                  <span
                    className={`w-[2.5px] rounded-full transition-all duration-150 ${
                      isMuted
                        ? 'h-1 bg-slate-600'
                        : isSpinning || landedSlice
                        ? 'h-2 bg-emerald-400'
                        : 'h-3 bg-emerald-400'
                    }`}
                  />
                  <span
                    className={`w-[2.5px] rounded-full transition-all duration-150 ${
                      isMuted
                        ? 'h-1 bg-slate-600'
                        : isSpinning || landedSlice
                        ? 'h-3 bg-sky-400'
                        : 'h-2 bg-emerald-400'
                    }`}
                  />
                </span>
                <span>{isMuted ? 'Chimes Off' : 'Chimes On'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShellState('PAUSED')}
                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                Pause (Esc)
              </button>
              {onExitShell && (
                <button
                  type="button"
                  onClick={onExitShell}
                  className="px-3 py-1.5 rounded-lg bg-red-950 hover:bg-red-900 border border-red-900/80 text-red-100 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Exit Module
                </button>
              )}
            </div>
          </div>

          {/* Bottom Perimeter Action Bar during WHEEL_STAGE */}
          {shellState === 'WHEEL_STAGE' && (
            <div className="flex flex-col items-center gap-2 pb-1">
              {landedSlice && (
                <div className="bg-slate-950/95 border border-amber-500/80 rounded-xl px-4 py-1.5 text-xs font-mono font-bold text-amber-300 shadow-lg">
                  Domain Selected: {landedSlice.label} ({landedSlice.subCode}) — Loading Assessment Item…
                </div>
              )}

              <div className="pointer-events-auto flex items-center gap-3 bg-slate-950/95 border border-slate-700/80 rounded-xl px-4 py-2.5 shadow-2xl">
                <button
                  type="button"
                  disabled={isSpinning}
                  onClick={triggerWheelSpin}
                  className="px-6 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-extrabold text-xs sm:text-sm tracking-wide transition-transform active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {isSpinning
                    ? 'Selecting BOH Food Safety Domain…'
                    : `Spin Assessment Wheel · Item #${questionNumber + 1} (Space / Click)`}
                </button>

                <span className="hidden sm:inline text-xs font-mono text-slate-300">
                  {difficultyConfig.label} Mode ({difficultyConfig.timerSeconds}s · {difficultyConfig.multiplierLabel}) · Keys 1-4
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          FORMAL POP-UP ASSESSMENT MODAL (WITH DIFFICULTY COUNTDOWN & MULTIPLIER)
         ===================================================================== */}
      {shellState === 'QUIZ_POPUP' && activeQuestion && (
        <div className="absolute inset-0 bg-slate-950/85 flex items-center justify-center p-4 z-30 overflow-y-auto">
          <div className="w-full max-w-2xl bg-slate-900 border border-slate-700 rounded-2xl overflow-hidden shadow-2xl">
            {/* Formal Corporate Accent Top Stripe & Countdown Bar */}
            <div className="h-1.5 w-full bg-slate-800">
              <div
                className={`h-full transition-[width] duration-75 ${
                  timeLeft <= 5
                    ? 'bg-red-500'
                    : timeLeft <= difficultyConfig.timerSeconds * 0.45
                    ? 'bg-amber-500'
                    : 'bg-emerald-500'
                }`}
                style={{
                  width: `${Math.max(0, Math.min(100, (timeLeft / difficultyConfig.timerSeconds) * 100))}%`,
                }}
              />
            </div>

            <div className="p-5 sm:p-6 space-y-4">
              {/* Branded Corporate Assessment Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-slate-800">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={BRAND_LOGO_URL}
                    alt="Jiangnan Hotpot Logo"
                    className="w-10 h-10 rounded-lg object-cover ring-1 ring-amber-500/60 bg-slate-950 shrink-0"
                  />
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-[11px] font-mono font-bold uppercase tracking-wide text-amber-400 truncate">
                      {activeQuestion.categoryLabel} · {activeQuestion.docCode}
                      {landedSlice?.multiplier === 2 ? ' · 2X JACKPOT' : ''}
                    </div>
                    <div className="text-xs text-slate-300 font-medium truncate">
                      SOP Reference: {activeQuestion.docTitle}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div
                    className={`px-3 py-1.5 rounded-lg border font-mono font-extrabold text-xs tabular-nums ${
                      timeLeft <= 5 && answerOutcome === null
                        ? 'bg-red-950/90 border-red-500 text-red-300'
                        : 'bg-slate-950 border-slate-700 text-slate-100'
                    }`}
                  >
                    {timeLeft.toFixed(1)}s
                  </div>
                  <div
                    className={`px-3 py-1.5 rounded-lg border bg-slate-950 font-mono font-bold text-xs tabular-nums ${difficultyConfig.accentBorder} ${difficultyConfig.accentText}`}
                  >
                    {difficultyConfig.label} · {difficultyConfig.multiplierLabel}
                  </div>
                  <div className="px-3 py-1.5 rounded-lg border bg-slate-950 border-slate-700 text-slate-300 font-mono font-bold text-xs tabular-nums">
                    #{questionNumber}/{TOTAL_ROUND_QUESTIONS}
                  </div>
                </div>
              </div>

              {/* Assessment Question Prompt */}
              <h3 className="text-base sm:text-lg font-bold text-white leading-snug">
                {activeQuestion.question}
              </h3>

              {/* 4 Formal Selectable Response Options */}
              <div className="space-y-2.5">
                {activeQuestion.options.map((optText, idx) => {
                  const isSelected = selectedOption === idx;
                  const isCorrect = idx === activeQuestion.answerIndex;

                  let btnClasses =
                    'bg-slate-950 hover:bg-slate-800/90 border-slate-800 hover:border-amber-500/60 text-slate-100';
                  if (answerOutcome !== null) {
                    if (isCorrect) {
                      btnClasses = 'bg-emerald-950/85 border-emerald-500 text-emerald-50';
                    } else if (isSelected) {
                      btnClasses = 'bg-red-950/85 border-red-500 text-red-100';
                    } else {
                      btnClasses = 'bg-slate-950/50 border-slate-800/60 text-slate-500';
                    }
                  }

                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={answerOutcome !== null}
                      onClick={() => handleSelectQuizOption(idx)}
                      className={`w-full text-left p-3.5 rounded-xl border text-xs sm:text-sm font-medium transition-colors flex items-start gap-3 cursor-pointer ${btnClasses}`}
                    >
                      <span className="font-mono font-bold text-amber-400 shrink-0">
                        {String.fromCharCode(65 + idx)}.
                      </span>
                      <span className="flex-1 leading-relaxed">{optText}</span>
                      {answerOutcome !== null && isCorrect && (
                        <span className="text-[11px] font-mono font-bold text-emerald-400 shrink-0">
                          COMPLIANT
                        </span>
                      )}
                      {answerOutcome !== null && isSelected && !isCorrect && (
                        <span className="text-[11px] font-mono font-bold text-red-400 shrink-0">
                          NON-COMPLIANT
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Official QA Rationale & Next Action once answered or timed out */}
              {answerOutcome !== null && (
                <div className="pt-3 border-t border-slate-800 space-y-3">
                  <div
                    className={`p-3.5 rounded-xl border text-xs leading-relaxed ${
                      answerOutcome === 'correct'
                        ? 'bg-emerald-950/50 border-emerald-500/50 text-emerald-200'
                        : 'bg-red-950/50 border-red-500/50 text-red-200'
                    }`}
                  >
                    <div className="font-mono font-bold mb-1">
                      {answerOutcome === 'correct' &&
                        `COMPLIANT RESPONSE · +${lastEarnedPoints} PTS (${difficultyConfig.label} ${difficultyConfig.multiplierLabel}${
                          landedSlice?.multiplier === 2 ? ' × 2X Jackpot' : ''
                        })`}
                      {answerOutcome === 'wrong' &&
                        'NON-COMPLIANT RESPONSE (-1 Compliance Life) — Official BOH Standard:'}
                      {answerOutcome === 'timeout' &&
                        `RESPONSE TIME EXPIRED (${difficultyConfig.timerSeconds}s Limit · -1 Compliance Life) — Official BOH Standard:`}
                    </div>
                    <p className="text-slate-200">{activeQuestion.explanation}</p>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-mono text-slate-400 tabular-nums">
                      Progress: {questionNumber}/{TOTAL_ROUND_QUESTIONS} · Verified: {correctCount}
                    </span>
                    <button
                      type="button"
                      onClick={handleProceedAfterQuiz}
                      className="px-6 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs sm:text-sm cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {lives <= 0
                        ? 'View Training Report'
                        : questionNumber >= TOTAL_ROUND_QUESTIONS
                        ? 'Complete Assessment (Space)'
                        : 'Continue to Wheel (Space)'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          FORMAL TRAINING BRIEFING & DIFFICULTY SELECTOR (TITLE SCREEN)
         ===================================================================== */}
      {shellState === 'TITLE_MENU' && (
        <div className="absolute inset-0 bg-gradient-to-b from-slate-950/95 via-slate-950/92 to-slate-950/98 flex flex-col justify-between p-5 sm:p-8 overflow-y-auto">
          {/* Formal Top Trainee Header Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800/90">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-slate-900 border border-amber-500/40 p-1 flex items-center justify-center shrink-0">
                <img
                  src={BRAND_LOGO_URL}
                  alt="Jiangnan Hotpot Official Logo"
                  className="w-full h-full object-contain rounded"
                />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-mono uppercase tracking-wider text-amber-400 font-semibold truncate">
                  Imperial Kitchen Group Inc. · Quality Assurance &amp; L&amp;D
                </div>
                <div className="text-xs text-slate-300 font-mono tabular-nums truncate">
                  Trainee: {staffName} · {staffPosition} · {staffBranch} · High Score: {highScore} PTS
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCodexOpen((p) => !p)}
                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
              >
                SOP Reference ({documents.length} Docs)
              </button>
              {onToggleFullViewport && (
                <button
                  type="button"
                  onClick={() => onToggleFullViewport(!isFullViewport)}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isFullViewport ? 'Windowed View' : 'Full Viewport'}
                </button>
              )}
              {onExitShell && (
                <button
                  type="button"
                  onClick={onExitShell}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Return to L&amp;D Hub
                </button>
              )}
            </div>
          </div>

          {/* Center Executive Briefing Lockup + Difficulty Selector */}
          <div className="my-auto max-w-4xl mx-auto w-full py-5 space-y-6">
            <div className="flex flex-col items-center text-center space-y-3">
              <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-slate-900 border-2 border-amber-500/70 p-2 shadow-2xl flex items-center justify-center">
                <img
                  src={BRAND_LOGO_URL}
                  alt="Jiangnan Hotpot Official Crest"
                  className="w-full h-full object-contain rounded-xl"
                />
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-amber-400 font-bold">
                  Jiangnan Hotpot · Back of the House (BOH) Competency Module
                </div>
                <h1
                  className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight"
                  style={{ textWrap: 'balance' }}
                >
                  BOH Food Safety Spin Assessment
                </h1>
                <p className="text-xs sm:text-sm text-slate-300 max-w-2xl mx-auto leading-relaxed">
                  Complete 10 randomized Back of the House (BOH) food safety verifications across all 8 mandatory kitchen compliance domains. Select an assessment difficulty tier below to set your response countdown speed and scoring multiplier.
                </p>
              </div>
            </div>

            {/* Interactive 3-Tier Difficulty Selector */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-400">
                <span>Select Assessment Difficulty Tier</span>
                <span className="tabular-nums text-slate-300">
                  Active: <strong className={difficultyConfig.accentText}>{difficultyConfig.label}</strong> ({difficultyConfig.timerSeconds}s · {difficultyConfig.multiplierLabel})
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3" role="radiogroup" aria-label="Assessment Difficulty Level">
                {(['easy', 'medium', 'expert'] as DifficultyLevel[]).map((lvl) => {
                  const cfg = DIFFICULTY_CONFIG[lvl];
                  const isSelected = difficulty === lvl;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => {
                        setDifficulty(lvl);
                        setTimeLeft(cfg.timerSeconds);
                      }}
                      className={`text-left rounded-xl p-4 border transition-colors cursor-pointer flex flex-col justify-between gap-2.5 ${
                        isSelected
                          ? `${cfg.accentBg} ${cfg.accentBorder} ring-1 ring-amber-400/50 shadow-lg`
                          : 'bg-slate-900/90 border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className={`text-sm font-extrabold tracking-tight ${isSelected ? 'text-white' : 'text-slate-200'}`}>
                            {cfg.label}
                          </span>
                          <span
                            className={`text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded border ${
                              isSelected
                                ? `${cfg.accentText} ${cfg.accentBorder} bg-slate-950/70`
                                : 'text-slate-400 border-slate-700 bg-slate-950/50'
                            }`}
                          >
                            {isSelected ? 'Selected' : 'Select'}
                          </span>
                        </div>
                        <div className={`text-[11px] font-semibold ${cfg.accentText}`}>
                          {cfg.tierName}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800/80 font-mono">
                        <div>
                          <div className="text-[10px] uppercase text-slate-400">Timer</div>
                          <div className="text-sm font-extrabold text-white tabular-nums">
                            {cfg.timerSeconds}s / Q
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] uppercase text-slate-400">Multiplier</div>
                          <div className={`text-sm font-extrabold tabular-nums ${cfg.accentText}`}>
                            {cfg.multiplierLabel} PTS
                          </div>
                        </div>
                      </div>

                      <p className="text-[11px] text-slate-300 leading-snug">
                        {cfg.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Primary Start Assessment CTA */}
            <div className="pt-1 flex flex-col items-center gap-2.5">
              <button
                type="button"
                onClick={startNewGameRun}
                className="px-8 py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-sm sm:text-base shadow-xl transition-transform active:scale-95 cursor-pointer whitespace-nowrap"
              >
                Start {difficultyConfig.label} Training Assessment (Enter / Space)
              </button>

              <div className="text-[11px] font-mono text-slate-400 text-center tabular-nums">
                Space Spin Wheel · 1-4 Answer · {difficultyConfig.timerSeconds}s Countdown ({difficultyConfig.multiplierLabel} Points) · Esc Pause · {questionBank.length} Curated BOH Items
              </div>
            </div>
          </div>

          {/* Formal 8-Domain BOH Food Safety Curriculum Matrix */}
          <div className="pt-4 border-t border-slate-800/80 max-w-5xl mx-auto w-full space-y-2">
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
              Assessed BOH Kitchen Food Safety Domains (8 Mandatory SOP Modules)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {WHEEL_SLICES.map((s) => (
                <div
                  key={s.id}
                  className="bg-slate-900/90 border border-slate-800 rounded-lg px-3 py-2 space-y-0.5"
                >
                  <div className="text-xs font-bold truncate" style={{ color: s.accentColor }}>
                    {s.shortTitle}
                  </div>
                  <div className="text-[10px] font-mono text-slate-400 truncate">
                    {s.subCode}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          FORMAL ASSESSMENT PAUSE / COMPLETION REPORT MODAL
         ===================================================================== */}
      {(shellState === 'PAUSED' || shellState === 'VICTORY' || shellState === 'GAME_OVER') && (
        <div className="absolute inset-0 bg-slate-950/92 flex items-center justify-center p-4 z-30 overflow-y-auto">
          <div className="w-full max-w-xl bg-slate-900 border border-slate-700 rounded-2xl overflow-hidden shadow-2xl">
            {/* Formal Branded Modal Header */}
            <div className="px-6 py-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-lg bg-slate-900 border border-amber-500/50 p-1 flex items-center justify-center shrink-0">
                  <img
                    src={BRAND_LOGO_URL}
                    alt="Jiangnan Hotpot Logo"
                    className="w-full h-full object-contain rounded"
                  />
                </div>
                <div className="min-w-0 text-left">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-amber-400 font-bold truncate">
                    Jiangnan Hotpot · BOH Food Safety QA
                  </div>
                  <div className="text-xs font-mono text-slate-300 truncate">
                    {staffName} · {staffPosition} · {staffBranch}
                  </div>
                </div>
              </div>
              <div
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono font-bold whitespace-nowrap shrink-0 ${difficultyConfig.accentBg} ${difficultyConfig.accentBorder} ${difficultyConfig.accentText}`}
              >
                {difficultyConfig.label} · {difficultyConfig.timerSeconds}s · {difficultyConfig.multiplierLabel}
              </div>
            </div>

            <div className="p-6 space-y-5 text-center">
              <div className="space-y-1">
                <div className="text-[11px] font-mono uppercase tracking-wider text-amber-400 font-semibold">
                  {shellState === 'PAUSED' && 'Training Session Suspended'}
                  {shellState === 'VICTORY' && '10-Question BOH Competency Audit Complete'}
                  {shellState === 'GAME_OVER' && 'Compliance Threshold Not Met — Retraining Advised'}
                </div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
                  {shellState === 'PAUSED' && 'Training Assessment Paused'}
                  {shellState === 'VICTORY' && 'BOH Food Safety Assessment Complete'}
                  {shellState === 'GAME_OVER' && 'Assessment Ended — Review SOPs'}
                </h2>
              </div>

              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                  <div className="text-[10px] font-mono uppercase text-slate-400">Total Score</div>
                  <div className="text-lg font-extrabold text-amber-400 font-mono tabular-nums">
                    {score}
                  </div>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                  <div className="text-[10px] font-mono uppercase text-slate-400">Verified</div>
                  <div className="text-lg font-extrabold text-emerald-400 font-mono tabular-nums">
                    {correctCount} / {TOTAL_ROUND_QUESTIONS}
                  </div>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                  <div className="text-[10px] font-mono uppercase text-slate-400">Best Streak</div>
                  <div className="text-lg font-extrabold text-white font-mono tabular-nums">
                    {maxStreak}x
                  </div>
                </div>
              </div>

              {/* Compact Difficulty Selector for Quick Re-Assessment */}
              <div className="text-left bg-slate-950 border border-slate-800 rounded-xl p-3.5 space-y-2">
                <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-slate-400">
                  <span>Difficulty Tier</span>
                  <span className="text-slate-300 tabular-nums">
                    {difficultyConfig.tierName}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(['easy', 'medium', 'expert'] as DifficultyLevel[]).map((lvl) => {
                    const cfg = DIFFICULTY_CONFIG[lvl];
                    const active = difficulty === lvl;
                    return (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => {
                          setDifficulty(lvl);
                          setTimeLeft(cfg.timerSeconds);
                        }}
                        className={`px-2.5 py-2 rounded-lg border text-center transition-colors cursor-pointer ${
                          active
                            ? `${cfg.accentBg} ${cfg.accentBorder} text-white`
                            : 'bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-600 hover:text-slate-200'
                        }`}
                      >
                        <div className="text-xs font-bold">{cfg.label}</div>
                        <div className={`text-[10px] font-mono tabular-nums ${active ? cfg.accentText : 'text-slate-400'}`}>
                          {cfg.timerSeconds}s · {cfg.multiplierLabel}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {masteredCodes.length > 0 && (
                <div className="text-left bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-1">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                    Verified SOPs &amp; Compliance References This Session:
                  </div>
                  <div className="text-xs font-mono text-emerald-300 leading-relaxed">
                    {masteredCodes.join(' · ')}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                {shellState === 'PAUSED' && (
                  <button
                    type="button"
                    onClick={() => setShellState('WHEEL_STAGE')}
                    className="px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Resume Assessment
                  </button>
                )}

                <button
                  type="button"
                  onClick={startNewGameRun}
                  className="px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Start {difficultyConfig.label} Assessment
                </button>

                <button
                  type="button"
                  onClick={() => setShellState('TITLE_MENU')}
                  className="px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Training Briefing
                </button>

                {onExitShell && (
                  <button
                    type="button"
                    onClick={onExitShell}
                    className="px-4 py-2.5 rounded-lg bg-red-950 hover:bg-red-900 border border-red-800/60 text-red-200 font-semibold text-xs whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Exit Module
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          BOH FOOD SAFETY SOP REFERENCE BANK DRAWER
         ===================================================================== */}
      {codexOpen && (
        <div className="absolute inset-0 bg-slate-950/96 z-40 flex flex-col p-6 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-lg bg-slate-900 border border-amber-500/50 p-1 flex items-center justify-center shrink-0">
                <img
                  src={BRAND_LOGO_URL}
                  alt="Jiangnan Hotpot Logo"
                  className="w-full h-full object-contain rounded"
                />
              </div>
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-extrabold text-white truncate">
                  BOH Food Safety SOP Reference Bank ({documents.length} Docs · {questionBank.length} Assessment Items)
                </h2>
                <p className="text-xs text-slate-400">
                  All 8 assessment domains draw directly from official Jiangnan Hotpot &amp; Imperial Kitchen Group Policies, SOPs, and Kitchen Checklists.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setCodexOpen(false)}
              className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer whitespace-nowrap shrink-0"
            >
              Close Reference (Tab)
            </button>
          </div>

          <div className="flex-1 overflow-y-auto py-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {documents.map((doc) => {
              const verified = masteredCodes.includes(doc.code);
              return (
                <div
                  key={doc.id}
                  className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 flex flex-col justify-between gap-2"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className="font-bold text-amber-400">{doc.code}</span>
                      <span className={verified ? 'text-emerald-400 font-bold' : 'text-slate-400'}>
                        {verified ? 'Verified' : doc.category}
                      </span>
                    </div>
                    <h4 className="text-xs font-bold text-white">{doc.title}</h4>
                    <p className="text-[11px] text-slate-400 line-clamp-2">{doc.summary}</p>
                  </div>
                  {onOpenDoc && (
                    <button
                      type="button"
                      onClick={() => {
                        setCodexOpen(false);
                        if (onExitShell) onExitShell();
                        onOpenDoc(doc);
                      }}
                      className="self-start text-[11px] font-semibold text-amber-300 hover:underline cursor-pointer"
                    >
                      Open Official SOP →
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
