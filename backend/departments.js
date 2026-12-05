// Admin login values mapped to the department names citizens file under
// (the cards in the citizen app's "Lodge Public Grievance" page).
const DEPARTMENTS = {
    financial_services: "Financial Services (Banking Division)",
    labour_employment: "Labour and Employment",
    income_tax: "Central Board of Direct Taxes (Income Tax)",
    posts: "Posts",
    telecommunications: "Telecommunications",
    personnel_training: "Personnel and Training",
    housing_urban: "Housing and Urban Affairs",
    health_welfare: "Health & Family Welfare",
};

const DEPARTMENT_KEYS = Object.keys(DEPARTMENTS);
const DEPARTMENT_NAMES = Object.values(DEPARTMENTS);

module.exports = { DEPARTMENTS, DEPARTMENT_KEYS, DEPARTMENT_NAMES };
