export type InspectionOrder = {
  id: string;
  customer: string;
  account: string;
  route: string;
  type: 'Express' | 'Wholesale' | 'Standard' | 'Discrepancy';
  products: number;
  ordered: string;
  collected: string;
  preparedBy: string;
  wait: string;
  priority: 'High' | 'Normal' | 'Urgent';
  staged: string;
  bay: string;
  status: string;
};

export const inspectionOrders: InspectionOrder[] = [
  { id: 'ORD-84920', customer: 'Lanka Supermarkets Ltd', account: 'ACC-3104 · Islandwide Central', route: 'Colombo 07 Hub', type: 'Express', products: 8, ordered: '24 cartons', collected: '24 cartons', preparedBy: 'Dhamika P. · Bay S2', wait: '58m', priority: 'High', staged: '10:14 AM', bay: 'Bay 04', status: 'Ready for inspection' },
  { id: 'ORD-84918', customer: 'Keells Retail Hub - Colombo 03', account: 'ACC-2211 · Scheduled Route A', route: 'Colombo 03', type: 'Wholesale', products: 12, ordered: '48 bottles', collected: '44 bottles', preparedBy: 'Sanjaya K. · Bay S4', wait: '42m', priority: 'Urgent', staged: '10:02 AM', bay: 'Bay 02', status: 'Shortage flagged' },
  { id: 'ORD-84915', customer: 'Cargills Food City Dep.', account: 'ACC-5518 · Wholesale Distribution', route: 'Rajagiriya', type: 'Standard', products: 6, ordered: '100 packs', collected: '100 packs', preparedBy: 'Thilini A. · Bay S3', wait: '31m', priority: 'Normal', staged: '09:51 AM', bay: 'Bay 04', status: 'Ready for inspection' },
  { id: 'ORD-84911', customer: 'Singha Mart Wholesalers', account: 'ACC-7720 · Tier-2 Distribution', route: 'Kandy Central', type: 'Wholesale', products: 4, ordered: '18 bottles', collected: '18 bottles', preparedBy: 'Ruwan B. · Bay S1', wait: '24m', priority: 'Normal', staged: '09:38 AM', bay: 'Bay 03', status: 'Ready for inspection' },
  { id: 'ORD-84902', customer: 'Grand Orion Hotel', account: 'ACC-6212 · Hospitality Account', route: 'Colombo Fort', type: 'Standard', products: 5, ordered: '60 units', collected: '58 units', preparedBy: 'Dhamika P. · Bay S2', wait: '18m', priority: 'Normal', staged: '09:25 AM', bay: 'Bay 04', status: 'Quantity mismatch' },
  { id: 'ORD-84897', customer: 'Salon Naturals Colombo', account: 'ACC-5412 · Retail Partner', route: 'Nugegoda', type: 'Express', products: 3, ordered: '36 units', collected: '36 units', preparedBy: 'Sanjaya K. · Bay S4', wait: '12m', priority: 'Normal', staged: '09:12 AM', bay: 'Bay 01', status: 'Ready for inspection' },
];

export type ReturnCase = {
  id: string;
  order: string;
  customer: string;
  product: string;
  sku: string;
  requested: number;
  received: number;
  reason: string;
  route: string;
  status: string;
  time: string;
};

export const returnCases: ReturnCase[] = [
  { id: 'RET-2041', order: 'ORD-83902', customer: 'Glow Beauty Salon & Spa', product: 'Ceylon Spices Cinnamon Sticks 100g', sku: 'CS-2023-OCT', requested: 12, received: 10, reason: 'Damaged outer seal', route: 'Route 7B · Regular Logistics Dropoff', status: 'Awaiting QC', time: '11:18 AM' },
  { id: 'RET-2039', order: 'ORD-84110', customer: 'Lanka Supermarkets Ltd', product: 'Professional Shampoo 1L', sku: 'BSN-SHM-01', requested: 18, received: 18, reason: 'Transit leakage', route: 'Kandy Central Hub', status: 'Urgent inspection', time: '10:42 AM' },
  { id: 'RET-2040', order: 'ORD-83765', customer: 'Cargills Food City', product: 'Kotmale UHT Milk 180ml', sku: 'KOT-UHT-180', requested: 24, received: 24, reason: 'Packaging dent', route: 'Galle Coast Route', status: 'Awaiting QC', time: '10:05 AM' },
  { id: 'RET-2038', order: 'ORD-83540', customer: 'Silk & Smooth Lounge', product: 'Argan Moisture Conditioner 1L', sku: 'ARG-CON-1L', requested: 6, received: 5, reason: 'Broken dispenser head', route: 'Battaramulla Hub', status: 'In intake', time: '09:40 AM' },
  { id: 'RET-2037', order: 'ORD-83412', customer: 'Royal Hair Studio', product: 'Keratin Infusion Mask 250ml', sku: 'KRT-MSK-250', requested: 12, received: 12, reason: 'Unopened return', route: 'Negombo Coastal', status: 'Awaiting QC', time: '09:05 AM' },
];

export const qcActivity = [
  { time: '11:22 AM', actor: 'Kasun Nimesh', action: 'Deliverer handover recorded', reference: 'ORD-84890', result: 'Passed', station: 'Bay 04' },
  { time: '10:45 AM', actor: 'Kasun Nimesh', action: 'Return QC result submitted', reference: 'RET-2041', result: 'Needs stock review', station: 'Bay 04' },
  { time: '10:15 AM', actor: 'Nuwan Perera', action: 'Quantity difference reported', reference: 'ORD-84918', result: 'Shortage flagged', station: 'Bay 02' },
  { time: '09:30 AM', actor: 'Kasun Nimesh', action: 'QC passed sticker verified', reference: 'ORD-84872', result: 'Released', station: 'Bay 04' },
  { time: '08:50 AM', actor: 'Thilini Alwis', action: 'Corrected order resubmitted', reference: 'ORD-84860', result: 'Reinspection', station: 'Bay 03' },
  { time: '08:15 AM', actor: 'Dhamika P.', action: 'Inspection started', reference: 'ORD-84920', result: 'In progress', station: 'Bay 04' },
];
