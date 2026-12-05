// Admin login values mapped to the department names citizens file under
// (the cards in the citizen app's "Lodge Public Grievance" page), with each
// department's grievance categories and subcategories.
const DEPARTMENT_LIST = [
    {
        key: "financial_services",
        name: "Financial Services (Banking Division)",
        categories: {
            "Accounts and deposits": ["Account opening or closure", "Wrong debit or charges", "KYC update", "Other"],
            "Loans": ["Loan sanction delay", "Interest or EMI dispute", "Education loan", "Other"],
            "ATM, cards and digital payments": ["Failed transaction not refunded", "Card blocked or misused", "UPI or net banking", "Other"],
            "Pension and government credits": ["Pension not credited", "DBT or subsidy not received", "Other"],
            "Branch service": ["Staff behaviour", "Delay at counter", "Other"],
        },
    },
    {
        key: "labour_employment",
        name: "Labour and Employment",
        categories: {
            "Wages": ["Wages not paid", "Below minimum wage", "Other"],
            "Provident fund (EPF)": ["Withdrawal or claim", "Transfer", "UAN or KYC", "Other"],
            "ESIC": ["Medical benefit", "Cash benefit", "Other"],
            "Workplace conditions": ["Safety", "Harassment", "Child or bonded labour", "Other"],
            "Employment services": ["Employment exchange", "Skill programme", "Other"],
        },
    },
    {
        key: "income_tax",
        name: "Central Board of Direct Taxes (Income Tax)",
        categories: {
            "Refunds": ["Refund not received", "Refund adjusted wrongly", "Other"],
            "PAN": ["New PAN", "Correction", "PAN-Aadhaar linking", "Other"],
            "Returns and processing": ["Return not processed", "Rectification", "Other"],
            "TDS": ["TDS mismatch in 26AS", "TDS certificate", "Other"],
            "Notices and demands": ["Wrong demand", "Notice not understood", "Other"],
        },
    },
    {
        key: "posts",
        name: "Posts",
        categories: {
            "Delivery": ["Not delivered", "Delayed delivery", "Wrong delivery", "Other"],
            "Lost or damaged article": ["Speed post", "Registered post", "Parcel", "Other"],
            "Money order": ["Not paid", "Delayed", "Other"],
            "Savings and insurance": ["Post office savings account", "Postal life insurance", "Other"],
            "Counter service": ["Staff behaviour", "Long wait", "Other"],
        },
    },
    {
        key: "telecommunications",
        name: "Telecommunications",
        categories: {
            "Network": ["No coverage", "Call drops", "Slow mobile data", "Other"],
            "Billing": ["Wrong charges", "Unrequested services", "Other"],
            "Number porting": ["Request stuck", "Rejected", "Other"],
            "Broadband and landline": ["Connection down", "New connection", "Other"],
            "Customer service": ["No response", "Staff behaviour", "Other"],
        },
    },
    {
        key: "personnel_training",
        name: "Personnel and Training",
        categories: {
            "Recruitment and exams": ["Result delayed", "Application issue", "Other"],
            "Service matters": ["Promotion", "Transfer", "Pay fixation", "Other"],
            "Central government pension": ["Pension not started", "Revision", "Other"],
            "Training": ["Certificate not issued", "Programme issue", "Other"],
        },
    },
    {
        key: "housing_urban",
        name: "Housing and Urban Affairs",
        categories: {
            "Housing schemes (PMAY)": ["Subsidy not released", "Application status", "Other"],
            "Water and sanitation": ["No water supply", "Sewage or drainage", "Garbage collection", "Other"],
            "Roads and street lights": ["Potholes", "Street lights not working", "Other"],
            "Building and property": ["Permission delay", "Illegal construction", "Other"],
            "Municipal services": ["Property tax", "Certificates", "Other"],
        },
    },
    {
        key: "health_welfare",
        name: "Health & Family Welfare",
        categories: {
            "Hospital services": ["Doctor not available", "Long waiting time", "Hygiene", "Other"],
            "Health schemes": ["Ayushman Bharat", "CGHS", "Other"],
            "Medicines": ["Not available", "Overcharging", "Other"],
            "Vaccination": ["Not available", "Certificate", "Other"],
            "Ambulance and emergency": ["Ambulance delay", "Emergency care", "Other"],
            "Staff behaviour": ["Rude behaviour", "Bribe demanded", "Other"],
        },
    },
];

const DEPARTMENTS = Object.fromEntries(DEPARTMENT_LIST.map(({ key, name }) => [key, name]));
const DEPARTMENT_KEYS = Object.keys(DEPARTMENTS);
const DEPARTMENT_NAMES = Object.values(DEPARTMENTS);
const CATEGORIES_BY_NAME = Object.fromEntries(DEPARTMENT_LIST.map(({ name, categories }) => [name, categories]));

module.exports = { DEPARTMENT_LIST, DEPARTMENTS, DEPARTMENT_KEYS, DEPARTMENT_NAMES, CATEGORIES_BY_NAME };
