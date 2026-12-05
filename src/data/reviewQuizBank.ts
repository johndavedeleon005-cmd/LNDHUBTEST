import { DepartmentCategory, DocumentType, FoodSafetyDoc, QuizQuestion } from '../types/foodSafety';

export interface ReviewQuizQuestion extends QuizQuestion {
  id: string;
  docId: string;
  docCode: string;
  docTitle: string;
  docType: DocumentType;
  category: DepartmentCategory;
}

/**
 * Supplemental verified questions covering every SOP & Policy in the Jiangnan Hotpot /
 * Imperial Kitchen Group L&D library so the 50-question Review Quiz spans ALL SOPs and standards.
 */
const SUPPLEMENTAL_SOP_QUESTIONS: Array<{
  docId: string;
  docCode: string;
  docTitle: string;
  docType: DocumentType;
  category: DepartmentCategory;
  question: string;
  options: string[];
  answerIndex: number;
  explanation: string;
}> = [
  // IKQA-SOP#001 Handwashing
  {
    docId: 'ikqa-sop-001',
    docCode: 'IKQA-SOP#001',
    docTitle: 'Standard Operating Procedure: Handwashing',
    docType: 'sop',
    category: 'Uniform & Visitor',
    question: 'What is the required total duration for the complete 6-step handwashing procedure under IKQA-SOP#001?',
    options: ['10 to 15 seconds', '20 to 25 seconds', '40 to 60 seconds total (at least 20s scrubbing)', '90 seconds minimum'],
    answerIndex: 2,
    explanation: 'IKQA-SOP#001 mandates a 6-step handwash lasting 40–60 seconds total, with at least 20 seconds of vigorous scrubbing.',
  },
  {
    docId: 'ikqa-sop-001',
    docCode: 'IKQA-SOP#001',
    docTitle: 'Standard Operating Procedure: Handwashing',
    docType: 'sop',
    category: 'Uniform & Visitor',
    question: 'Why is bar soap strictly prohibited at all kitchen and restroom handwash stations under IKQA-SOP#001?',
    options: [
      'Bar soap leaves slippery residue on dishes',
      'Bar soap harbors bacterial reservoirs; only liquid antimicrobial soap in dispensers is permitted',
      'Bar soap expires faster than liquid soap',
      'Bar soap is reserved for dining table cleaning',
    ],
    answerIndex: 1,
    explanation: 'IKQA-SOP#001 prohibits bar soap because wet bars harbor bacterial reservoirs; only dispensed liquid antimicrobial soap is permitted.',
  },
  // IKQA-SOP#002 Personnel Hygiene
  {
    docId: 'ikqa-sop-002',
    docCode: 'IKQA-SOP#002',
    docTitle: 'Standard Operating Procedure: Personnel Hygiene',
    docType: 'sop',
    category: 'Uniform & Visitor',
    question: 'How must hair restraints and headgear be worn inside food handling zones under IKQA-SOP#002?',
    options: [
      'Hairnets are optional for staff with short hair',
      'Hair must be fully enclosed inside a hairnet/cap so no stray strands or bangs protrude',
      'Only kitchen cooks wear hairnets; dishwashers do not',
      'Hairnets may be worn above the ears for comfort',
    ],
    answerIndex: 1,
    explanation: 'All hair must be completely restrained inside clean headgear/hairnets with zero stray strands protruding.',
  },
  // IKQA-SOP#003 IPM
  {
    docId: 'ikqa-sop-003',
    docCode: 'IKQA-SOP#003',
    docTitle: 'Standard Operating Procedure: Integrated Pest Management',
    docType: 'sop',
    category: 'Sanitation & Pest',
    question: 'Under IKQA-SOP#003, how must staff respond if pest droppings or sightings occur during operations?',
    options: [
      'Spray store-bought aerosol insect killer directly over the station',
      'Log the sighting, isolate affected food/area, and escalate to management/licensed PCO without self-spraying chemicals',
      'Wait until the monthly PCO visit before reporting',
      'Sweep the area and continue plating normally',
    ],
    answerIndex: 1,
    explanation: 'Staff are strictly forbidden from spraying consumer pesticides; sightings must be reported immediately for PCO action and food isolation.',
  },
  // IKQA-SOP#004 FIFO & FEFO
  {
    docId: 'ikqa-sop-004',
    docCode: 'IKQA-SOP#004',
    docTitle: 'Standard Operating Procedure: Storage FIFO & FEFO',
    docType: 'sop',
    category: 'Receiving & Storage',
    question: 'When stocking newly received chilled goods into a walk-in chiller under IKQA-SOP#004, where must new stock be placed?',
    options: [
      'In front of older items for easier counting',
      'Behind or underneath existing stock so older/sooner-to-expire stock is pulled first',
      'On the floor near the door until tomorrow',
      'Mixed randomly with opened sauces',
    ],
    answerIndex: 1,
    explanation: 'Under FIFO & FEFO, newer stock or stock with later expiration dates is placed behind/under existing stock.',
  },
  // IKQA-SOP#005 Product Recall & Traceability
  {
    docId: 'ikqa-sop-005',
    docCode: 'IKQA-SOP#005',
    docTitle: 'Standard Operating Procedure: Product Recall and Traceability',
    docType: 'sop',
    category: 'Receiving & Storage',
    question: 'Under IKQA-SOP#005, what exact tag must be placed on quarantined goods during a recall event?',
    options: [
      '"STAFF MEAL ONLY"',
      '"RECALL: DO NOT USE / NOT FOR CONSUMPTION"',
      '"USE FIRST TODAY"',
      '"RETURN NEXT MONTH"',
    ],
    answerIndex: 1,
    explanation: 'Recalled goods must be immediately isolated and conspicuously tagged "RECALL: DO NOT USE / NOT FOR CONSUMPTION".',
  },
  {
    docId: 'ikqa-sop-005',
    docCode: 'IKQA-SOP#005',
    docTitle: 'Standard Operating Procedure: Product Recall and Traceability',
    docType: 'sop',
    category: 'Receiving & Storage',
    question: 'How must sub-recipes transferred into secondary containers preserve traceability under IKQA-SOP#005?',
    options: [
      'Only write the prep cook initials',
      'Preserve the original supplier batch/lot number and expiration date on the secondary container label',
      'No label is needed if used within the same day',
      'Discard the original box without recording lot numbers',
    ],
    answerIndex: 1,
    explanation: 'Internal culinary traceability requires preserving original supplier batch/lot numbers on secondary sub-recipe containers.',
  },
  // IKQA-SOP#006 Employee Training
  {
    docId: 'ikqa-sop-006',
    docCode: 'IKQA-SOP#006',
    docTitle: 'Standard Operating Procedure: Employee Training',
    docType: 'sop',
    category: 'Corporate & Quality',
    question: 'Under IKQA-SOP#006, when must new hires complete their mandatory induction orientation?',
    options: [
      'After their first 30 shifts',
      'Prior to working any active kitchen or service floor shifts',
      'Only before annual audits',
      'Whenever convenient during slow hours',
    ],
    answerIndex: 1,
    explanation: 'New hires cannot work active shifts without completing mandatory induction orientation first.',
  },
  // IKQA-SOP#007 Crisis Management
  {
    docId: 'ikqa-sop-007',
    docCode: 'IKQA-SOP#007',
    docTitle: 'Standard Operating Procedure: Crisis Management',
    docType: 'sop',
    category: 'Corporate & Quality',
    question: 'During a food safety crisis or regulatory inspection incident under IKQA-SOP#007, who handles external or media statements?',
    options: [
      'Any kitchen staff who witnessed the event',
      'The FOH Receptionist at the door',
      'Exclusively the Crisis Director (President/Owner) or designated Communications Lead',
      'Social media page moderators',
    ],
    answerIndex: 2,
    explanation: 'Staff must never admit liability or speak to media; all external communications route exclusively through the President/Crisis Director.',
  },
  // IKQA-SOP#008 Personal Effects
  {
    docId: 'ikqa-sop-008',
    docCode: 'IKQA-SOP#008',
    docTitle: 'Standard Operating Procedure: Personal Effects',
    docType: 'sop',
    category: 'Uniform & Visitor',
    question: 'What is the rule regarding personal mobile phones and drinking tumblers in food prep areas under IKQA-SOP#008?',
    options: [
      'Phones may rest on prep tables if in a waterproof case',
      'Phones are banned in food prep; drinks are allowed only in company-approved lidded tumblers on designated lower shelves',
      'Open mugs are allowed on the pass line',
      'Staff can answer calls while wearing prep gloves',
    ],
    answerIndex: 1,
    explanation: 'Phones are prohibited in food prep areas (use in breakroom then wash hands), and hydration is restricted to approved lidded tumblers on lower shelves.',
  },
  // IKQA-SOP#009 Waste Management
  {
    docId: 'ikqa-sop-009',
    docCode: 'IKQA-SOP#009',
    docTitle: 'Standard Operating Procedure: Waste Management',
    docType: 'sop',
    category: 'Sanitation & Pest',
    question: 'Under IKQA-SOP#009, what must be done to discarded boxes, bags, and stickers bearing Jiangnan Hotpot branding before disposal?',
    options: [
      'Stack them neatly outside by the back door',
      'Deface, tear, or destroy all brand logos and shred brochures to protect intellectual property',
      'Reuse branded meat boxes for wet garbage at guest tables',
      'Give branded packaging to scrap collectors intact',
    ],
    answerIndex: 1,
    explanation: 'All discarded packaging bearing Jiangnan Hotpot branding must be defaced or destroyed before disposal.',
  },
  // IKQA-SOP#010 Cross Contamination
  {
    docId: 'ikqa-sop-010',
    docCode: 'IKQA-SOP#010',
    docTitle: 'Standard Operating Procedure: Cross - Contamination',
    docType: 'sop',
    category: 'Operations & Maintenance',
    question: 'Which meat serving plate colors correspond to US Beef, Pork Belly, and Angus Beef under IKQA-SOP#010?',
    options: [
      'Blue = US Beef; White = Pork Belly; Black = Angus Beef',
      'Red/Yellow = US Beef; Brown/Green = Pork Belly; Orange = Angus Beef',
      'Green = US Beef; Red = Pork Belly; Yellow = Angus Beef',
      'All raw meats use white ceramic plates',
    ],
    answerIndex: 1,
    explanation: 'IKQA-SOP#010 defines Red/Yellow plates for US Beef, Brown/Green plates for Pork Belly, and Orange plates for Angus Beef.',
  },
  {
    docId: 'ikqa-sop-010',
    docCode: 'IKQA-SOP#010',
    docTitle: 'Standard Operating Procedure: Cross - Contamination',
    docType: 'sop',
    category: 'Operations & Maintenance',
    question: 'Which cutting board color is strictly designated for raw poultry under IKQA-SOP#010?',
    options: ['Red', 'Yellow', 'Blue', 'Brown'],
    answerIndex: 1,
    explanation: 'Cutting board matrix: Red = Raw Meat, Yellow = Raw Poultry, Blue = Raw Seafood, Green = Produce, Brown = Cooked/Dairy, White = Allergen-Free.',
  },
  // IKQA-SOP#011 Retention Sample
  {
    docId: 'ikqa-sop-011',
    docCode: 'IKQA-SOP#011',
    docTitle: 'Standard Operating Procedure: Food Retention Sample',
    docType: 'sop',
    category: 'Receiving & Storage',
    question: 'What temperature and packaging standards are mandated for daily food retention samples under IKQA-SOP#011?',
    options: [
      'Room temperature in open tasting cups',
      'Vacuum-sealed sterile PE bags stored in dedicated retention freezers (≤-18°C) or chillers (≤4°C)',
      'Stored alongside raw staff meals in the breakroom fridge',
      'Reheated and served to late guests after 5 days',
    ],
    answerIndex: 1,
    explanation: 'Retention samples must be sealed in sterile food-grade PE bags and stored at ≤4°C (refrigerated) or ≤-18°C (frozen) in dedicated units.',
  },
  // IKQA-SOP#012 Wire Slicer
  {
    docId: 'ikqa-sop-012',
    docCode: 'IKQA-SOP#012',
    docTitle: 'Standard Operating Procedure: Cutting and Portioning Luncheon Meat',
    docType: 'sop',
    category: 'Operations & Maintenance',
    question: 'What hygiene & equipment steps are required after finishing luncheon meat slicing under IKQA-SOP#012?',
    options: [
      'Wipe the wire with a dry apron and leave it on the counter',
      'Thoroughly wash, rinse, sanitize, and properly store the wire slicer and preparation utensils after each shift',
      'Dip only the handle in warm water',
      'Leave slices uncovered on the slicer overnight',
    ],
    answerIndex: 1,
    explanation: 'Slicers and prep utensils must be thoroughly washed, rinsed, sanitized, and stored after each shift, and wires inspected before every use.',
  },
  // IKQAP#005 Employee Health & Exclusion
  {
    docId: 'ikqap-005',
    docCode: 'IKQAP#005',
    docTitle: 'Employee Health and Exclusion Policy',
    docType: 'policy',
    category: 'Allergens & Health',
    question: 'Under IKQAP#005, what action is mandatory if a food handler reports vomiting, diarrhea, jaundice, or one of the Big 5 pathogens?',
    options: [
      'Restrict them to bussing tables only',
      'Immediate EXCLUSION from the store (must stay home and obtain medical clearance before returning)',
      'Have them wear double gloves and a mask',
      'Allow them to work dishwashing only',
    ],
    answerIndex: 1,
    explanation: 'Vomiting, diarrhea, jaundice, or Big 5 infections (Salmonella, Shigella, E. Coli, Hepatitis A, Norovirus) require immediate Exclusion from work.',
  },
  {
    docId: 'ikqap-005',
    docCode: 'IKQAP#005',
    docTitle: 'Employee Health and Exclusion Policy',
    docType: 'policy',
    category: 'Allergens & Health',
    question: 'Which five pathogens are classified as the "Big 5" requiring immediate exclusion under IKQAP#005?',
    options: [
      'Influenza, Dengue, Rhinovirus, Strep, Measles',
      'Salmonella, Shigella, E. Coli, Hepatitis A, and Norovirus',
      'Listeria, Yeast, Mold, Pollen, and Lactose',
      'Candida, Herpes, Malaria, Tetanus, and Polio',
    ],
    answerIndex: 1,
    explanation: 'The Big 5 foodborne pathogens under IKQAP#005 are Salmonella, Shigella, E. Coli, Hepatitis A, and Norovirus.',
  },
  // IKQAP#006 Pest Control Policy
  {
    docId: 'ikqap-006',
    docCode: 'IKQAP#006',
    docTitle: 'Pest Control Policy',
    docType: 'policy',
    category: 'Sanitation & Pest',
    question: 'What clearance rule applies to all dry storage inventory under IKQAP#006 (Pest Control Policy)?',
    options: [
      'At least 6 inches (15 cm) off the floor and away from walls',
      '1 inch off the floor is sufficient',
      'Boxes may sit flat on tiled floors',
      '3 meters away from any wall',
    ],
    answerIndex: 0,
    explanation: 'Inventory must maintain at least 6 inches (15 cm) floor clearance and clearance from walls to deny pest harborage and allow inspection.',
  },
  {
    docId: 'ikqap-006',
    docCode: 'IKQAP#006',
    docTitle: 'Pest Control Policy',
    docType: 'policy',
    category: 'Sanitation & Pest',
    question: 'When must air curtains at loading docks and exterior doors be running under IKQAP#006?',
    options: [
      'Only during summer months',
      'Whenever loading dock or exterior doors are open for deliveries',
      'Only after store closing',
      'Once a week during deep cleaning',
    ],
    answerIndex: 1,
    explanation: 'Air curtains must be operational and turned ON whenever exterior doors or loading bays are open to block flying pests.',
  },
  // IKQAP#007 Chemical Storage
  {
    docId: 'ikqap-007',
    docCode: 'IKQAP#007',
    docTitle: 'Chemical Storage and Handling Policy',
    docType: 'policy',
    category: 'Sanitation & Pest',
    question: 'Where must cleaning chemicals and sanitizers be stored under IKQAP#007?',
    options: [
      'On top shelves above dry food ingredients',
      'Inside a dedicated, locked cabinet marked "CHEMICAL STORAGE ONLY" strictly isolated from food and packaging',
      'Underneath the soup prep table for convenience',
      'Inside unlabeled plastic water bottles near the sink',
    ],
    answerIndex: 1,
    explanation: 'Chemicals must never be stored above, next to, or below food/packaging and must remain in a dedicated locked chemical station with secondary labels.',
  },
  {
    docId: 'ikqap-007',
    docCode: 'IKQAP#007',
    docTitle: 'Chemical Storage and Handling Policy',
    docType: 'policy',
    category: 'Sanitation & Pest',
    question: 'What information is mandatory on all transferred chemical spray bottles under IKQAP#007?',
    options: [
      'Only the store branch name',
      'Common chemical name and exact dilution ratio (secondary labeling)',
      'Only a colored piece of tape',
      'No label if used within 2 hours',
    ],
    answerIndex: 1,
    explanation: 'Secondary containers/spray bottles must clearly display the common chemical name and dilution ratio.',
  },
  // IKQAP#008 Approved Supplier Policy
  {
    docId: 'ikqap-008',
    docCode: 'IKQAP#008',
    docTitle: 'Approved Supplier Policy',
    docType: 'policy',
    category: 'Receiving & Storage',
    question: 'Under IKQAP#008, what must new approved suppliers submit for their first three deliveries?',
    options: [
      'A handwritten receipt only',
      'A Certificate of Analysis (COA) verifying product safety and compliance',
      'A menu sample photo',
      'An employee ID photocopy',
    ],
    answerIndex: 1,
    explanation: 'All ingredients must come exclusively from the Approved Supplier List (ASL), and new suppliers must submit COAs for their first 3 deliveries.',
  },
  // IKQAP#009 Receiving Inspection Policy
  {
    docId: 'ikqap-009',
    docCode: 'IKQAP#009',
    docTitle: 'Receiving Inspection Policy',
    docType: 'policy',
    category: 'Receiving & Storage',
    question: 'How must discrepant or questionable incoming goods be handled under IKQAP#009?',
    options: [
      'Mix them into walk-in stock and use them quickly',
      'Label them with a Red HOLD sticker and place them in the designated quarantine area (or reject at dock)',
      'Leave them outside in the sun until QA arrives',
      'Serve them to staff as meals',
    ],
    answerIndex: 1,
    explanation: 'Discrepant goods must be rejected or labeled with a Red HOLD sticker and isolated in the quarantine area.',
  },
  // IKQAP#010 Thawing Policy
  {
    docId: 'ikqap-010',
    docCode: 'IKQAP#010',
    docTitle: 'Thawing Policy',
    docType: 'policy',
    category: 'Temperature & Cold Chain',
    question: 'Which of the following is one of the 4 strictly approved thawing methods under IKQAP#010?',
    options: [
      'Thawing on stainless prep counters at room temperature',
      'Refrigerated thawing on bottom chiller shelves at ≤5°C (or cold running potable water ≤21°C for max 4 hrs)',
      'Soaking unwrapped meat in hot water at 50°C',
      'Leaving frozen boxes on the loading dock overnight',
    ],
    answerIndex: 1,
    explanation: 'Only 4 methods are approved: Refrigerator (≤5°C on bottom shelves), Cold running water (≤21°C, max 4h), Microwave (cook immediately), or Direct cooking.',
  },
  {
    docId: 'ikqap-010',
    docCode: 'IKQAP#010',
    docTitle: 'Thawing Policy',
    docType: 'policy',
    category: 'Temperature & Cold Chain',
    question: 'On which shelf level inside a walk-in chiller must raw frozen meats be thawed under IKQAP#010?',
    options: [
      'Top shelf above ready-to-eat foods',
      'Middle shelf beside washed vegetables',
      'Bottom shelves inside catch trays to prevent drip contamination onto other food',
      'On the chiller fan guard',
    ],
    answerIndex: 2,
    explanation: 'Raw thawing must always occur on bottom shelves in catch pans so purge drips cannot contaminate cooked or produce items.',
  },
  // IKQAP#011 Storage Hierarchy Policy
  {
    docId: 'ikqap-011',
    docCode: 'IKQAP#011',
    docTitle: 'Storage Hierarchy Policy',
    docType: 'policy',
    category: 'Receiving & Storage',
    question: 'What is the mandatory vertical storage hierarchy from TOP to BOTTOM inside chillers under IKQAP#011?',
    options: [
      'Top = Raw Pork/Beef; Middle = Seafood; Bottom = Ready-to-Eat foods',
      'Top = Ready-to-Eat / Cooked Foods; Middle = Washed Produce; Bottom = Raw Proteins & Seafood',
      'Top = Raw Poultry; Middle = Cooked Soup; Bottom = Produce',
      'Items may be stacked in any order if covered with foil',
    ],
    answerIndex: 1,
    explanation: 'IKQAP#011 enforces: Top = RTE / Cooked Foods -> Middle = Produce -> Bottom = Raw Meats, Poultry & Seafood.',
  },
  // IKQAP#012 Personal Hygiene and Uniform Policy
  {
    docId: 'ikqap-012',
    docCode: 'IKQAP#012',
    docTitle: 'Personal Hygiene and Uniform Policy',
    docType: 'policy',
    category: 'Uniform & Visitor',
    question: 'What footwear and jewelry standards apply to all kitchen and dining shifts under IKQAP#012?',
    options: [
      'Open sandals and sports watches are permitted',
      'Closed-toe non-slip safety shoes are mandatory; no watches, artificial nails, or rings (only a plain smooth wedding band)',
      'Acrylic nail polish is allowed with clear top coat',
      'Sneakers without non-slip soles are allowed for cashiers',
    ],
    answerIndex: 1,
    explanation: 'IKQAP#012 requires closed-toe non-slip safety shoes and strictly prohibits jewelry, artificial nails, and watches (only a plain wedding band is permitted).',
  },
  // IKQAP#013 Visitor and Contractor Policy
  {
    docId: 'ikqap-013',
    docCode: 'IKQAP#013',
    docTitle: 'Visitor and Contractor Policy',
    docType: 'policy',
    category: 'Uniform & Visitor',
    question: 'What mandatory security and foreign-object check must be performed on contractors/visitors entering and exiting food zones under IKQAP#013?',
    options: [
      'Allow them to keep phones and pens in shirt pockets',
      'Inspect and count clothing buttons before entry & upon exit, empty all shirt/front pockets, and prohibit phones/cameras',
      'Provide only shoe covers with no health check',
      'Allow photography if flash is turned off',
    ],
    answerIndex: 1,
    explanation: 'IKQAP#013 mandates pre/post clothing button counts, emptying all front pockets of pens/coins, and banning phones/cameras inside food processing areas.',
  },
  // IKQAP#014 Preventive Maintenance Policy
  {
    docId: 'ikqap-014',
    docCode: 'IKQAP#014',
    docTitle: 'Preventive Maintenance Policy',
    docType: 'policy',
    category: 'Operations & Maintenance',
    question: 'What protocol must be completed before restarting food machinery after an equipment repair under IKQAP#014?',
    options: [
      'Resume cooking immediately after the technician tightens the bolts',
      'The 4-step Clean Break Protocol: Repair -> SSOP Sanitation -> QA ATP swab/visual verification -> CAR sign-off',
      'Use duct tape temporarily until spare parts arrive next week',
      'Lubricate food contact gears with general automotive grease',
    ],
    answerIndex: 1,
    explanation: 'IKQAP#014 bans temporary fasteners (tape/zip-ties), requires NSF H1 food-grade lubricants, and mandates the Clean Break Protocol before restart.',
  },
  // IKQAP#016 Records Retention Policy
  {
    docId: 'ikqap-016',
    docCode: 'IKQAP#016',
    docTitle: 'Records Retention Policy',
    docType: 'policy',
    category: 'Corporate & Quality',
    question: 'Under IKQAP#016, how long must daily temperature logs vs. incident/recall/regulatory audit logs be retained?',
    options: [
      '7 days for both',
      'Daily temperature logs: 1 year (current 0–6 months in active on-site binders); Recall, complaint & audit logs: 3 years',
      '30 days on-site only',
      '6 months for incident logs and 10 years for daily temp logs',
    ],
    answerIndex: 1,
    explanation: 'IKQAP#016 specifies 1 year for daily temperature/prep logs (with 0–6 months in on-site binders) and 3 years for recall, complaint, and audit logs.',
  },
  // IKQAP#017 Glass & Brittle Plastic Policy
  {
    docId: 'ikqap-017',
    docCode: 'IKQAP#017',
    docTitle: 'Glass and Brittle Plastic Policy',
    docType: 'policy',
    category: 'Operations & Maintenance',
    question: 'In the event of broken glass or brittle plastic in a prep area under IKQAP#017, what quarantine radius applies?',
    options: [
      '30 centimeters around the shard',
      'A strict 3-meter (10-ft) quarantine radius; halt production, discard exposed food/packaging, and dispose shards in a Sharps container',
      '1 meter only if food was uncovered',
      'Vacuum and keep cooking if shards appear localized',
    ],
    answerIndex: 1,
    explanation: 'IKQAP#017 mandates immediate halt, 3-meter (10-ft) quarantine, discarding exposed food inside the radius, Sharps disposal, and CAR clearance.',
  },
  // IKQAP#018 GMP Policy
  {
    docId: 'ikqap-018',
    docCode: 'IKQAP#018',
    docTitle: 'Good Manufacturing Practices Policy',
    docType: 'policy',
    category: 'Corporate & Quality',
    question: 'At minimum, how frequently must all food-contact surfaces be cleaned and sanitized during operations under IKQAP#018?',
    options: [
      'Once at closing only',
      'At least TWICE per shift (plus between raw/allergen switches)',
      'Every Monday morning',
      'Only when visibly stained',
    ],
    answerIndex: 1,
    explanation: 'IKQAP#018 requires cleaning and sanitizing all food-contact surfaces at minimum twice per shift, plus sanitizing RPCs before entering the Clean Zone.',
  },
  // IKQAP#019 Food Fraud Policy
  {
    docId: 'ikqap-019',
    docCode: 'IKQAP#019',
    docTitle: 'Food Fraud Policy',
    docType: 'policy',
    category: 'Corporate & Quality',
    question: 'If a restaurant runs out of a specified menu item (e.g., Angus Beef or US Beef) under IKQAP#019, what is the only compliant action?',
    options: [
      'Silently substitute regular beef without telling the guest',
      'Inform the guest transparently prior to service or mark the item 86 / unavailable (Truth in Menu mandate)',
      'Adjust the seasoning to mask the difference',
      'Serve a smaller portion of pork instead',
    ],
    answerIndex: 1,
    explanation: 'IKQAP#019 enforces Truth in Menu and prohibits silent substitution (Economically Motivated Adulteration).',
  },
  // IKQAP#020 Equipment Calibration Policy
  {
    docId: 'ikqap-020',
    docCode: 'IKQAP#020',
    docTitle: 'Equipment Calibration Policy',
    docType: 'policy',
    category: 'Operations & Maintenance',
    question: 'When performing a daily Ice-Point Calibration check on a probe thermometer under IKQAP#020, what reading is acceptable?',
    options: [
      '0°C within ±2°C allowable tolerance after 30 seconds submerged in an ice-water bath',
      '10°C ±5°C',
      '-18°C ±2°C',
      'Any reading under 15°C',
    ],
    answerIndex: 0,
    explanation: 'Thermometers are verified daily via Ice-Point (0°C) or Boiling-Point (100°C) with ±2°C tolerance; failed devices are tagged "OUT OF SERVICE".',
  },
  // IKQAP#021 Good Warehousing Practices Policy
  {
    docId: 'ikqap-021',
    docCode: 'IKQAP#021',
    docTitle: 'Good Warehousing Practices Policy',
    docType: 'policy',
    category: 'Receiving & Storage',
    question: 'What pallet stacking and Material Handling Equipment (MHE) rules apply in commissary warehouses under IKQAP#021?',
    options: [
      'Overhanging boxes are acceptable if wrapped once',
      'Pallets must be stacked in stable interlocking patterns with zero overhang, stretch-wrapped, and MHE checked daily before operation',
      'Forklifts may be driven by any available kitchen trainee',
      'Fire exits may hold temporary overflow pallets for up to 24 hours',
    ],
    answerIndex: 1,
    explanation: 'IKQAP#021 mandates interlocking pallet stacks with zero overhang, unobstructed aisles/fire exits, and daily pre-operational MHE safety checklists.',
  },
  // Extra SOP / Policy Reinforcement Questions to ensure 70+ distinct pool across all SOPs
  {
    docId: 'ikqap-001',
    docCode: 'IKQAP#001',
    docTitle: 'Food Safety Policy',
    docType: 'policy',
    category: 'Corporate & Quality',
    question: 'What does "CLAYGO" mean in Jiangnan Hotpot kitchens under IKQAP#001?',
    options: [
      'Clean Last At Closing Only',
      'Clean As You Go — continuous active-shift sanitation rather than waiting until closing',
      'Cold Logistics And Yield Governance Office',
      'Check Labels After Yield Generation',
    ],
    answerIndex: 1,
    explanation: 'CLAYGO (Clean As You Go) must be practiced continuously throughout every shift.',
  },
  {
    docId: 'ikqap-003',
    docCode: 'IKQAP#003',
    docTitle: 'Cold Chain Management',
    docType: 'policy',
    category: 'Temperature & Cold Chain',
    question: 'Under the 30-Minute Batch Prep rule in IKQAP#003, how much TCS food should be pulled from refrigeration at once?',
    options: [
      'An entire shift’s 8-hour supply',
      'Only the quantity that can be prepped within 30 minutes before returning to cold storage',
      '2 hours worth of meat',
      'Half of the walk-in chiller rack',
    ],
    answerIndex: 1,
    explanation: 'Only withdraw quantities that can be prepped within 30 minutes to prevent prolonged exposure in the Temperature Danger Zone.',
  },
  {
    docId: 'ikqap-004',
    docCode: 'IKQAP#004',
    docTitle: 'Allergen Management Policy',
    docType: 'policy',
    category: 'Allergens & Health',
    question: 'Does boiling hotpot soup broth at 100°C destroy peanut, shellfish, or soy allergens under IKQAP#004?',
    options: [
      'Yes, boiling for 10 minutes destroys all allergens',
      'No — cooking NEVER destroys allergens; allergen cross-contact is permanent',
      'Yes, if vinegar is added',
      'Only peanut proteins break down under boiling',
    ],
    answerIndex: 1,
    explanation: 'High heat kills bacteria but NEVER destroys allergen proteins; allergen cross-contact is permanent.',
  },
  {
    docId: 'ikqa-sop-010',
    docCode: 'IKQA-SOP#010',
    docTitle: 'Standard Operating Procedure: Cross - Contamination',
    docType: 'sop',
    category: 'Operations & Maintenance',
    question: 'What chronological batching order must be followed during prep when allergen-free and standard runs share prep equipment?',
    options: [
      'Allergen items first, allergen-free last',
      'Clean Run FIRST (allergen-free, RTE, clean vegetables) followed by Raw/Allergen Run at shift end',
      'Random order depending on ticket arrival',
      'Raw seafood first, then salads',
    ],
    answerIndex: 1,
    explanation: 'IKQA-SOP#010 mandates Clean Run first (allergen-free/RTE) followed by Raw/Allergen Run, with full sanitation between runs.',
  },
  {
    docId: 'jnld-chk-foh-rec-001',
    docCode: 'JNLD-CHK-FOH-REC-001',
    docTitle: 'FOH Receptionist Checklist & Service Flow (Version 1)',
    docType: 'checklist',
    category: 'Station Checklists',
    question: 'What is the maximum hotpot dining duration and the excessive leftover penalty under Jiangnan Hotpot FOH Receptionist standards?',
    options: [
      '90 minutes dining time and ₱500 fee',
      '2-hour dining limit and ₱1,000 per table excessive leftover charge (No Leftover Policy)',
      '3-hour dining limit with free takeout',
      'Unlimited dining time with no leftover policy',
    ],
    answerIndex: 1,
    explanation: 'Receptionists must brief unlimited package guests on the 2-hour dining window and the ₱1,000 No Leftover Policy.',
  },
];

function normalizeText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Builds the complete pool of verified questions from:
 *  1. Every document's authored `quizQuestions` (standard + master-uploaded custom SOPs)
 *  2. The verified `SUPPLEMENTAL_SOP_QUESTIONS` pool covering all SOPs & Policies
 *  3. Any remaining custom uploaded documents lacking 4-choice questions (derived from real quickRules/keyTakeaways)
 */
export function buildMasterReviewQuestionPool(documents: FoodSafetyDoc[]): ReviewQuizQuestion[] {
  const seenQuestions = new Set<string>();
  const pool: ReviewQuizQuestion[] = [];
  const docById = new Map(documents.map((d) => [d.id, d]));

  const pushUnique = (item: ReviewQuizQuestion) => {
    const key = normalizeText(item.question);
    if (!key || seenQuestions.has(key)) return;
    if (!Array.isArray(item.options) || item.options.length < 2) return;
    seenQuestions.add(key);
    pool.push(item);
  };

  // 1. Authored quizQuestions on every document (including custom uploaded docs)
  for (const doc of documents) {
    (doc.quizQuestions || []).forEach((q, idx) => {
      const answerIndex =
        typeof q.answerIndex === 'number'
          ? q.answerIndex
          : typeof q.correctAnswer === 'number'
          ? q.correctAnswer
          : 0;
      pushUnique({
        id: `${doc.id}-authored-${idx}`,
        docId: doc.id,
        docCode: doc.code,
        docTitle: doc.title,
        docType: doc.type,
        category: doc.category,
        question: q.question,
        options: q.options,
        answerIndex,
        explanation: q.explanation,
      });
    });
  }

  // 2. Supplemental verified SOP & Policy questions
  SUPPLEMENTAL_SOP_QUESTIONS.forEach((sq, idx) => {
    const matchedDoc = docById.get(sq.docId);
    pushUnique({
      id: `${sq.docId}-supp-${idx}`,
      docId: matchedDoc?.id || sq.docId,
      docCode: matchedDoc?.code || sq.docCode,
      docTitle: matchedDoc?.title || sq.docTitle,
      docType: matchedDoc?.type || sq.docType,
      category: matchedDoc?.category || sq.category,
      question: sq.question,
      options: sq.options,
      answerIndex: sq.answerIndex,
      explanation: sq.explanation,
    });
  });

  // 3. Any Master-uploaded custom documents that didn't come with quizQuestions
  for (const doc of documents) {
    const alreadyHasQ = pool.some((q) => q.docId === doc.id);
    if (!alreadyHasQ && doc.keyTakeaways && doc.keyTakeaways.length > 0) {
      const takeaway = doc.keyTakeaways[0];
      pushUnique({
        id: `${doc.id}-custom-auto-0`,
        docId: doc.id,
        docCode: doc.code,
        docTitle: doc.title,
        docType: doc.type,
        category: doc.category,
        question: `According to ${doc.code} (${doc.title}), which compliance requirement must staff follow?`,
        options: [
          takeaway,
          'Skip documentation during peak service hours to save time',
          'Wait until quarterly Head Office inspection before applying this standard',
          'Allow temporary verbal workarounds without supervisor verification',
        ],
        answerIndex: 0,
        explanation: `${doc.code}: ${takeaway}`,
      });
    }
  }

  return pool;
}

/**
 * Selects exactly 50 distinct questions across ALL different SOPs, Policies, Checklists, and Guides.
 * Prioritizes 1 question from every single SOP first, then every Policy/Checklist/Guide in round-robin
 * passes so the 50-question Review Quiz guarantees full multi-SOP coverage.
 */
export function build50QuestionSopReviewQuiz(
  documents: FoodSafetyDoc[],
  shuffleOrder = true
): ReviewQuizQuestion[] {
  const TARGET_COUNT = 50;
  const fullPool = buildMasterReviewQuestionPool(documents);

  // Group questions by document ID
  const buckets = new Map<string, ReviewQuizQuestion[]>();
  for (const q of fullPool) {
    const arr = buckets.get(q.docId) || [];
    arr.push(q);
    buckets.set(q.docId, arr);
  }

  // Order documents so every SOP (`type === 'sop'`) is sampled first, then Checklists, Guides, Policies
  const typePriority: Record<DocumentType, number> = {
    sop: 0,
    checklist: 1,
    guide: 2,
    policy: 3,
  };

  const orderedDocIds = Array.from(buckets.keys()).sort((aId, bId) => {
    const qa = buckets.get(aId)![0];
    const qb = buckets.get(bId)![0];
    const diff = (typePriority[qa.docType] ?? 9) - (typePriority[qb.docType] ?? 9);
    if (diff !== 0) return diff;
    return qa.docCode.localeCompare(qb.docCode);
  });

  if (shuffleOrder) {
    for (const docId of orderedDocIds) {
      buckets.set(docId, shuffleArray(buckets.get(docId)!));
    }
  }

  const selected: ReviewQuizQuestion[] = [];
  const usedIds = new Set<string>();

  // Round-robin across all documents so every single SOP & Policy gets fair representation
  let round = 0;
  while (selected.length < TARGET_COUNT) {
    let addedInRound = false;
    for (const docId of orderedDocIds) {
      if (selected.length >= TARGET_COUNT) break;
      const list = buckets.get(docId)!;
      if (round < list.length) {
        const candidate = list[round];
        if (!usedIds.has(candidate.id)) {
          usedIds.add(candidate.id);
          selected.push(candidate);
          addedInRound = true;
        }
      }
    }
    if (!addedInRound) break;
    round++;
  }

  return shuffleOrder ? shuffleArray(selected) : selected;
}
