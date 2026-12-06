// Fills the database with a realistic demo: the shared demo citizen and demo
// officer behind the one-click "demo account" buttons, and about fifty
// grievances across all eight departments, with conversations, resolution
// checklists, reopened cases and spam flags. Run from backend/:
//   npm run seed-demo
// Safe to run again: it removes and recreates only records that belong to the
// @demo.jansunwai.test domain. All people and details are fictional.
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
require("dotenv").config({ path: path.resolve(__dirname, "../../.env.local"), quiet: true });
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const User = require("../models/user");
const Staff = require("../models/staff");
const Grievance = require("../models/grievance");
const Message = require("../models/grievance-message");
const { DEPARTMENT_LIST } = require("../departments");
const { assessSpam } = require("../utils/spam");
const { uploadsBucket, storedFileName } = require("../utils/files");
const { model, vectors } = require("../utils/ai/similar");

const DOMAIN = "demo.jansunwai.test";
const DEMO_EMAILS = new RegExp(`@${DOMAIN.replaceAll(".", "\\.")}$`);
const DAY_MS = 24 * 60 * 60 * 1000;
const EMBED_BATCH = 16;
const EMBED_PAUSE_MS = 12000; // Gemini's free tier allows few embedding requests a minute.

const DEPARTMENT = Object.fromEntries(DEPARTMENT_LIST.map((d) => [d.key, d]));

// The officer who handles each department's cases in the demo.
const OFFICERS = {
    posts: "Rekha Iyer",
    telecommunications: "Vikram Joshi",
    financial_services: "Meera Pillai",
    income_tax: "Arjun Malhotra",
    labour_employment: "Sunita Rawat",
    housing_urban: "Kabir Siddiqui",
    health_welfare: "Dr. Neha Kulkarni",
    personnel_training: "Rohit Bhatia",
};

const DEMO_CITIZEN = {
    name: "Nisha Agarwal", email: `citizen@${DOMAIN}`, gender: "Female", phone: 9876500001,
    address: "B-14, Vibhuti Khand, Gomti Nagar", city: "Lucknow", state: "Uttar Pradesh", pincode: 226010,
};
const DEMO_OFFICER = { name: "Demo Officer", email: `officer@${DOMAIN}`, department: "all" };

// Other citizens appear only as complainants; they have no account.
const PEOPLE = Object.fromEntries([
    "Rahul Gupta", "Fatima Shaikh", "Suresh Kumar", "Lakshmi Narayanan", "Harpreet Kaur", "Ankit Mishra",
    "Deepa Menon", "Imran Qureshi", "Pooja Das", "Manoj Yadav", "Kavita Joshi", "Arvind Reddy",
].map((name) => [name, { name, email: `${name.toLowerCase().replace(/\s+/g, ".")}@${DOMAIN}` }]));
const ME = DEMO_CITIZEN;

// Each case: department, category › subcategory, who filed it, how many days
// ago, its current status and what happened in the conversation. Thread items
// are [kind, days after filing, text]: "citizen" and "officer" messages,
// "guidance" (a checklist, which closes the case), "solved" and "reopen".
const CASES = [
    // ---- The demo citizen's own grievances ----
    {
        dept: "posts", cat: "Lost or damaged article", sub: "Speed post", by: ME, days: 9, status: "Under Review",
        urgency: "medium", urgencyReason: "Documents sent by speed post, stuck for over a week.",
        files: ["speed-post-receipt.png", "tracking-history.pdf"],
        facts: { referenceNumbers: ["EM556677889IN"], amounts: ["Rs 47.20"], places: ["Lucknow", "Kanpur"], dates: ["24-11-2026"] },
        text: "I booked a speed post (EM556677889IN) at Lucknow GPO on 24 November with my daughter's college admission documents for Kanpur. Tracking has shown \"Item dispatched to Kanpur NSH\" since 25 November and nothing after that. The admission deadline is 15 December. The receipt and tracking page are attached.",
        thread: [
            ["officer", 1, "Thank you, Ms Agarwal. I have raised a trace with Kanpur NSH. Can you confirm the addressee's full address and a phone number we can share with the delivery post office?"],
            ["citizen", 1.2, "R. Shankar, 117/45 Kakadeo, Kanpur 208025. Phone 98390 00000. He is available all day."],
            ["officer", 8.6, "Kanpur NSH found the bag, it had been sent to Kanpur Cantt by mistake. It is now with the Kakadeo delivery office and should be delivered tomorrow. I will update you once it is delivered."],
        ],
    },
    {
        dept: "telecommunications", cat: "Number porting", sub: "Request stuck", by: ME, days: 6, status: "Resolution Provided",
        urgency: "medium",
        text: "I generated a porting code (UPC) on 24 November to move my mobile number to another operator. The new SIM was activated but my old operator has not released the number for six days, so I have no service on either SIM. I need my number for bank OTPs.",
        thread: [
            ["officer", 2, "We have checked with the porting clearing house. Your request is on hold because the old operator reported an unpaid bill of Rs 312 from October."],
            ["citizen", 2.3, "I didn't know about that bill. I can pay it today."],
            ["guidance", 3, [
                "Pay the pending Rs 312 through the old operator's app or any of their stores and keep the receipt.",
                "Wait 24 hours, then send PORT followed by your number to 1900 to generate a fresh UPC.",
                "Give the new UPC to the new operator's store; porting completes within 3 working days.",
                "If it still fails, reply here with the new UPC and the payment receipt.",
            ]],
        ],
    },
    {
        dept: "income_tax", cat: "Refunds", sub: "Refund not received", by: ME, days: 24, status: "Investigation",
        urgency: "low",
        text: "My income tax return for AY 2026-27 was processed under section 143(1) on 18 August with a refund of Rs 18,450, but the refund has not reached my SBI account. The refund status page says \"Refund paid\" but my bank has no such credit.",
        thread: [
            ["officer", 2, "The refund was issued on 22 August to an account ending 4471. Is that your current account?"],
            ["citizen", 3, "No, that account was closed last year. My current account ends in 0932 and is pre-validated on the portal."],
            ["officer", 5, "Thank you. The refund came back unpaid and we have started the reissue to your validated account. This needs approval from the refund banker; I will update you here."],
        ],
    },
    {
        dept: "housing_urban", cat: "Roads and street lights", sub: "Street lights not working", by: ME, days: 41, status: "Resolution Provided",
        text: "All eight street lights on the main road of Vibhuti Khand, between the market and the park, have not worked for three weeks. The road is completely dark after 6 pm and two chain-snatching incidents have happened.",
        thread: [
            ["officer", 2, "Forwarded to the municipal electrical wing. Their team will inspect on Friday."],
            ["guidance", 6, [
                "The electrical wing replaced the faulty feeder cable on 1 November; all eight lights were working at the evening check.",
                "If any light goes off again, call the municipal helpline 1533 with the pole number painted on it.",
            ]],
            ["solved", 7],
            ["citizen", 7.1, "All lights are working. Thank you for the quick action."],
        ],
    },
    {
        dept: "financial_services", cat: "ATM, cards and digital payments", sub: "Failed transaction not refunded", by: ME, days: 19, status: "Under Review",
        urgency: "medium",
        text: "On 7 November I paid Rs 2,500 by UPI to a pharmacy. The payment failed in the app but the money was debited from my bank account (UPI reference 432918774410). The pharmacy confirms they did not receive it. It has not been reversed after 10 days.",
        thread: [
            ["officer", 2, "Your bank has raised a chargeback with the beneficiary bank. Failed UPI debits are reversed within T+5 days under RBI's turnaround rules, so this is overdue."],
            ["guidance", 4, [
                "The beneficiary bank has confirmed the transaction failed; the reversal of Rs 2,500 was initiated on 21 November.",
                "Check your account statement for a credit with the same UPI reference.",
                "If the amount is credited late, you are entitled to Rs 100 a day compensation for the delay; ask your branch for it in writing.",
            ]],
            ["reopen", 9],
            ["citizen", 9.1, "It has been five days since the reversal was initiated and the money is still not in my account."],
            ["officer", 10, "We have escalated to the bank's nodal officer and asked for the reversal transaction ID. I will update you as soon as I hear back."],
        ],
    },
    {
        dept: "health_welfare", cat: "Health schemes", sub: "Ayushman Bharat", by: ME, days: 1, status: "Complaint Filed",
        urgency: "high", urgencyReason: "Surgery delayed for a 68-year-old patient.",
        text: "My father (68) has an Ayushman Bharat card. The empanelled private hospital in Aliganj is asking us to deposit Rs 22,000 for his cataract surgery, saying the package does not cover the lens. His surgery is scheduled for next week.",
        thread: [],
    },
    {
        dept: "labour_employment", cat: "Provident fund (EPF)", sub: "Withdrawal or claim", by: ME, days: 128, status: "Resolution Provided",
        text: "My EPF final settlement claim (Form 19) filed in July is showing \"Under process\" for 40 days. I left my job in May. UAN is linked with Aadhaar and my bank account.",
        thread: [
            ["officer", 3, "The claim was held because your date of exit was not marked by the employer."],
            ["guidance", 9, [
                "Your previous employer has now marked the date of exit as 31 May 2026.",
                "The claim has been settled; Rs 1,84,300 will reach your bank account within 3 working days.",
                "You can check the status under Online Services → Track Claim Status on the member portal.",
            ]],
            ["solved", 12],
        ],
    },

    // ---- Posts ----
    {
        dept: "posts", cat: "Lost or damaged article", sub: "Speed post", by: PEOPLE["Rahul Gupta"], days: 47, status: "Resolution Provided",
        text: "Speed post EM441209876IN booked from Jaipur GPO to Pune on 12 October. Tracking stuck at Pune NSH for 9 days. It contains my passport renewal documents.",
        thread: [
            ["officer", 1, "We have raised a trace with Pune NSH."],
            ["guidance", 4, [
                "We traced the article to the sorting hub where its last scan was recorded; it had been mis-sorted.",
                "The hub has rebagged it for delivery; expect it within 3 working days.",
                "If it does not arrive by then, file a claim at your booking post office with the receipt; compensation is twice the speed post charge.",
            ]],
            ["solved", 6],
        ],
    },
    {
        dept: "posts", cat: "Lost or damaged article", sub: "Speed post", by: PEOPLE["Imran Qureshi"], days: 83, status: "Resolution Provided",
        text: "My speed post to Chennai (EM300112233IN), booked on 1 September from Hyderabad GPO, shows delivered but the addressee never got it. The signature on the delivery record is not theirs.",
        thread: [
            ["officer", 2, "The delivery postman has been asked for a statement and the beat is being checked."],
            ["guidance", 8, [
                "The article was delivered to a neighbouring flat by mistake and has been recovered.",
                "It will be redelivered to the correct address within 2 days, against the addressee's signature.",
                "The postman has been counselled. If the article is not received, reply here and a compensation claim will be registered.",
            ]],
            ["solved", 10],
        ],
    },
    {
        dept: "posts", cat: "Delivery", sub: "Delayed delivery", by: PEOPLE["Pooja Das"], days: 5, status: "Under Review",
        text: "A registered letter from the Kolkata passport office was posted on 20 November and still has not reached me in Salt Lake Sector 3. Article RK551203348IN.",
        thread: [["officer", 1, "We are checking with the Salt Lake delivery office and will update you."]],
    },
    {
        dept: "posts", cat: "Money order", sub: "Not paid", by: PEOPLE["Manoj Yadav"], days: 33, status: "Investigation",
        text: "I sent an electronic money order of Rs 5,000 to my mother in Ballia from Varanasi on 1 November. She has not received it and the village post office says it has not arrived.",
        thread: [
            ["officer", 2, "The eMO was shown as paid on 2 November according to our records. We are checking the payee's signature with the branch post office."],
            ["citizen", 3, "My mother is sure she did not receive any money. She cannot sign, she uses a thumb impression."],
            ["officer", 6, "That is important. The Sub-divisional inspector will visit the branch office this week to examine the paid voucher."],
        ],
    },
    {
        dept: "posts", cat: "Lost or damaged article", sub: "Parcel", by: PEOPLE["Deepa Menon"], days: 15, status: "Resolution Provided",
        text: "A parcel of handloom sarees (booked as Business Parcel from Kochi to Delhi) arrived torn open and two of the five sarees were missing. The customer refused delivery.",
        thread: [
            ["officer", 2, "Please share the booking receipt number and the declared value."],
            ["citizen", 2.5, "Receipt BP883104455IN, declared value Rs 18,000, insured."],
            ["guidance", 7, [
                "Your parcel was insured, so you can claim the value of the missing items.",
                "Submit the claim form with the booking receipt and the invoice for the two sarees at Kochi head post office within 90 days of booking.",
                "The returned parcel will be delivered back to you; keep its packaging for inspection.",
            ]],
        ],
    },
    {
        dept: "posts", cat: "Savings and insurance", sub: "Post office savings account", by: PEOPLE["Suresh Kumar"], days: 2, status: "Complaint Filed",
        text: "Interest on my Senior Citizen Savings Scheme account at Patna GPO for the quarter ending September has not been credited to my linked savings account. I depend on this income.",
        thread: [],
    },
    {
        dept: "posts", cat: "Counter service", sub: "Long wait", by: PEOPLE["Kavita Joshi"], days: 62, status: "Resolution Provided",
        text: "At Dehradun HPO only one counter is open for speed post and parcels on Saturdays. I waited 1 hour 40 minutes to book one parcel. Many elderly people were standing.",
        thread: [
            ["guidance", 5, [
                "A second counter now opens for booking on Saturdays from 10 am to 2 pm.",
                "Senior citizens can use the dedicated window at counter 4.",
                "You can also book parcels online with pickup from home on the India Post website.",
            ]],
            ["solved", 7],
        ],
    },
    {
        dept: "posts", cat: "Delivery", sub: "Wrong delivery", by: PEOPLE["Arvind Reddy"], days: 3, status: "Complaint Filed",
        text: "For the last month my letters and bank statements are being delivered to house number 2-14 instead of 2-41 in our lane in Kukatpally. My neighbour has returned some, but a credit card was also sent.",
        thread: [],
    },
    {
        dept: "posts", cat: "Savings and insurance", sub: "Postal life insurance", by: PEOPLE["Harpreet Kaur"], days: 21, status: "Under Review",
        text: "My Postal Life Insurance policy matured on 1 October. I submitted the maturity claim at Ludhiana HO on 3 October but the amount has not been paid.",
        thread: [["officer", 3, "Your claim file has been located at the Postal Accounts office. Verification is pending."]],
    },
    {
        dept: "posts", cat: "Delivery", sub: "Other", by: PEOPLE["Ankit Mishra"], days: 11, status: "Rejected",
        text: "WIN BIG!!! Earn Rs 50,000 daily from home, free bonus offer, click now https://bit.ly/fast-money-offer",
        thread: [],
    },

    // ---- Telecommunications ----
    {
        dept: "telecommunications", cat: "Number porting", sub: "Rejected", by: PEOPLE["Fatima Shaikh"], days: 55, status: "Resolution Provided",
        text: "My porting request was rejected twice with the reason \"UPC mismatch\" even though I entered the code exactly as received by SMS.",
        thread: [
            ["guidance", 3, [
                "The UPC is valid for 4 days in most circles; both your codes had expired before the request reached the old operator.",
                "Generate a fresh UPC by sending PORT and your number to 1900.",
                "Submit it at the new operator's store the same day; porting completes within 3 working days.",
            ]],
            ["solved", 6],
        ],
    },
    {
        dept: "telecommunications", cat: "Network", sub: "Call drops", by: PEOPLE["Manoj Yadav"], days: 28, status: "Investigation",
        text: "In our village Chaubeypur (Varanasi district) calls drop every one or two minutes and mobile data does not work at all for most of the day since the tower near the school was shut in October.",
        thread: [
            ["officer", 4, "The local telecom office has confirmed the tower was shut for a lease dispute. We have asked the operator for a restoration date."],
        ],
    },
    {
        dept: "telecommunications", cat: "Billing", sub: "Unrequested services", by: PEOPLE["Lakshmi Narayanan"], days: 37, status: "Resolution Provided",
        text: "Rs 99 is being deducted every month for a caller tune and a \"music pack\" I never activated. I am 71 years old and did not press any button.",
        thread: [
            ["guidance", 5, [
                "Both value-added services have been deactivated.",
                "A refund of Rs 297 for the last three months will be credited to your prepaid balance within 7 days.",
                "To block all such services in future, send STOP to 155223 from your number.",
            ]],
            ["solved", 8],
        ],
    },
    {
        dept: "telecommunications", cat: "Broadband and landline", sub: "Connection down", by: PEOPLE["Pooja Das"], days: 4, status: "Under Review",
        text: "My fibre broadband in Salt Lake has been down for six days. I work from home and have lost three days of work. The complaint number given by the operator is 4471023.",
        thread: [
            ["officer", 1, "We have escalated docket 4471023 to the operator's appellate authority."],
            ["citizen", 3.2, "A technician came but said the fibre cable is cut on the main road and left. Still no connection."],
        ],
    },
    {
        dept: "telecommunications", cat: "Customer service", sub: "Other", by: PEOPLE["Ankit Mishra"], days: 8, status: "Complaint Filed",
        text: "BEST LOAN OFFER instant approval call now, cheap loan offer guaranteed, free gift for first 100 callers",
        thread: [],
    },

    // ---- Financial services ----
    {
        dept: "financial_services", cat: "ATM, cards and digital payments", sub: "Failed transaction not refunded", by: PEOPLE["Rahul Gupta"], days: 70, status: "Resolution Provided",
        text: "I tried to withdraw Rs 10,000 at an ATM in Malviya Nagar, Jaipur on 20 September. The machine showed a timeout and gave no cash, but my account was debited. My bank has not reversed it after 15 days.",
        thread: [
            ["guidance", 4, [
                "The ATM's cash log confirmed no cash was dispensed; the bank has reversed Rs 10,000 to your account.",
                "Because the reversal took longer than 5 working days, Rs 1,000 compensation (Rs 100 a day) has also been credited.",
                "Check your statement for both credits; reply here if either is missing.",
            ]],
            ["solved", 5],
        ],
    },
    {
        dept: "financial_services", cat: "Pension and government credits", sub: "Pension not credited", by: PEOPLE["Lakshmi Narayanan"], days: 26, status: "Investigation",
        text: "My family pension has not been credited for October and November. I submitted my life certificate through Jeevan Pramaan on 2 November and received the confirmation.",
        thread: [
            ["officer", 3, "The bank's pension processing centre is checking why the life certificate was not updated against your account."],
        ],
    },
    {
        dept: "financial_services", cat: "Loans", sub: "Education loan", by: PEOPLE["Imran Qureshi"], days: 16, status: "Under Review",
        text: "I applied for an education loan of Rs 6 lakh for my MBA on the Vidya Lakshmi portal two months ago. The branch keeps asking for new documents and has not given a decision. Fees are due on 31 December.",
        thread: [["officer", 2, "We have asked the branch for the status of your application and the reason for the delay."]],
    },
    {
        dept: "financial_services", cat: "Accounts and deposits", sub: "KYC update", by: PEOPLE["Kavita Joshi"], days: 2, status: "Complaint Filed",
        text: "My savings account has been frozen for KYC even though I submitted Aadhaar and PAN at the branch twice, in September and October. I cannot withdraw my salary.",
        thread: [],
    },
    {
        dept: "financial_services", cat: "Accounts and deposits", sub: "Wrong debit or charges", by: PEOPLE["Harpreet Kaur"], days: 44, status: "Resolution Provided",
        text: "The bank charged me Rs 590 as \"minimum balance charges\" on my Basic Savings Bank Deposit account, which has no minimum balance requirement.",
        thread: [
            ["guidance", 3, [
                "BSBD accounts have no minimum balance requirement, so the charge was wrong.",
                "Rs 590 has been refunded to your account.",
                "The bank has corrected the account type in its system so the charge does not repeat.",
            ]],
            ["solved", 4],
        ],
    },

    // ---- Income tax ----
    {
        dept: "income_tax", cat: "Refunds", sub: "Refund not received", by: PEOPLE["Arvind Reddy"], days: 90, status: "Resolution Provided",
        text: "My ITR for AY 2026-27 was processed in July with a refund of Rs 9,870 but it has not been credited even after two months.",
        thread: [
            ["guidance", 5, [
                "The refund failed because your bank account was not pre-validated on the e-filing portal.",
                "Log in to the e-filing portal, go to My Profile → My Bank Account, and pre-validate the account.",
                "Then use Services → Refund Reissue to request the refund again; it is usually credited within 2–3 weeks.",
            ]],
            ["solved", 30],
        ],
    },
    {
        dept: "income_tax", cat: "PAN", sub: "Correction", by: PEOPLE["Fatima Shaikh"], days: 12, status: "Under Review",
        text: "I applied for a correction of my name in PAN (spelling as in Aadhaar) on 10 November. The acknowledgement shows \"under process\" and my bank KYC is stuck because of the mismatch.",
        thread: [["officer", 2, "Your application is with the PAN processing agency. We have asked for its status."]],
    },
    {
        dept: "income_tax", cat: "TDS", sub: "TDS mismatch in 26AS", by: PEOPLE["Deepa Menon"], days: 20, status: "Resolution Provided",
        text: "TDS of Rs 12,000 deducted by my employer for the April–June quarter is not showing in Form 26AS, so my return shows tax payable.",
        thread: [
            ["guidance", 6, [
                "Your employer quoted a wrong PAN in the TDS return for that quarter.",
                "Ask the employer to file a correction statement with your correct PAN.",
                "The credit appears in Form 26AS within about a week after the correction is processed; then file a revised return or rectification.",
            ]],
        ],
    },
    {
        dept: "income_tax", cat: "Notices and demands", sub: "Wrong demand", by: PEOPLE["Suresh Kumar"], days: 1, status: "Complaint Filed",
        text: "I received an intimation with a demand of Rs 46,300 for AY 2025-26 because my TDS credit was not considered, although it is in Form 26AS. I am a retired teacher.",
        thread: [],
    },

    // ---- Labour and employment ----
    {
        dept: "labour_employment", cat: "Provident fund (EPF)", sub: "Withdrawal or claim", by: PEOPLE["Rahul Gupta"], days: 14, status: "Under Review",
        text: "My EPF advance claim for my sister's marriage was rejected with the reason \"bank account details do not match\". The account is the same one linked to my UAN.",
        thread: [["officer", 2, "We are checking the cancelled cheque you uploaded against the bank details in your UAN."]],
    },
    {
        dept: "labour_employment", cat: "Wages", sub: "Wages not paid", by: PEOPLE["Manoj Yadav"], days: 22, status: "Investigation",
        urgency: "high", urgencyReason: "Thirty workers without wages for three months.",
        text: "About 30 of us worked at a housing construction site in Varanasi from August to October. The contractor has not paid wages for three months and now does not answer calls.",
        thread: [
            ["officer", 3, "The Labour Enforcement Officer has been asked to inspect the site and summon the contractor and the principal employer."],
            ["citizen", 5, "The contractor came to the site yesterday and said he will pay only half."],
            ["officer", 6, "Please do not accept a partial settlement in writing. The principal employer is also liable for unpaid wages. The hearing is fixed for next week."],
        ],
    },
    {
        dept: "labour_employment", cat: "Provident fund (EPF)", sub: "Transfer", by: PEOPLE["Fatima Shaikh"], days: 76, status: "Resolution Provided",
        text: "My PF transfer from my previous employer (Form 13) has been pending for 3 months. Both accounts are under the same UAN.",
        thread: [
            ["guidance", 7, [
                "The transfer was pending approval from your previous employer; it has now been approved.",
                "The balance has moved to your current PF account; check it in your passbook on the member portal.",
            ]],
            ["solved", 9],
        ],
    },
    {
        dept: "labour_employment", cat: "ESIC", sub: "Cash benefit", by: PEOPLE["Kavita Joshi"], days: 3, status: "Complaint Filed",
        text: "I was on medical leave for 20 days after an accident at the factory. My ESIC sickness benefit has not been paid even though the dispensary issued certificates.",
        thread: [],
    },

    // ---- Housing and urban affairs ----
    {
        dept: "housing_urban", cat: "Housing schemes (PMAY)", sub: "Subsidy not released", by: PEOPLE["Ankit Mishra"], days: 39, status: "Investigation",
        text: "My PMAY-Urban house in Bhopal was completed and geotagged in June, but the third instalment of the subsidy has not been released.",
        thread: [
            ["officer", 4, "The city mission office says the geotag photo for the final stage was rejected. We have asked them to inspect again."],
        ],
    },
    {
        dept: "housing_urban", cat: "Water and sanitation", sub: "No water supply", by: PEOPLE["Lakshmi Narayanan"], days: 52, status: "Resolution Provided",
        urgency: "high",
        text: "There has been no piped water supply in our street in Velachery for four days. More than 60 families are affected and private tankers are charging Rs 800.",
        thread: [
            ["guidance", 2, [
                "A burst main near the junction was repaired on 16 October and supply has been restored.",
                "Free tanker supply was arranged for the street until the repair.",
                "Report future breaks to the water board helpline with your street name.",
            ]],
            ["solved", 3],
        ],
    },
    {
        dept: "housing_urban", cat: "Water and sanitation", sub: "Garbage collection", by: PEOPLE["Pooja Das"], days: 7, status: "Under Review",
        text: "Garbage has not been collected from our lane in Salt Lake Sector 3 for ten days. The bins are overflowing and stray dogs scatter it on the road.",
        thread: [["officer", 2, "The ward sanitation inspector has been asked to restore daily collection."]],
    },
    {
        dept: "housing_urban", cat: "Roads and street lights", sub: "Potholes", by: PEOPLE["Imran Qureshi"], days: 2, status: "Complaint Filed",
        text: "Deep potholes on the service road outside Kukatpally metro station have caused two scooter accidents this week. Water collects in them and they cannot be seen at night.",
        thread: [],
    },

    // ---- Health and family welfare ----
    {
        dept: "health_welfare", cat: "Health schemes", sub: "Ayushman Bharat", by: PEOPLE["Suresh Kumar"], days: 65, status: "Resolution Provided",
        text: "An empanelled hospital in Patna asked us to pay Rs 35,000 for my wife's gallbladder surgery even though she has an Ayushman card, saying the package rate is too low.",
        thread: [
            ["guidance", 3, [
                "Treatment under an Ayushman Bharat package is cashless; an empanelled hospital cannot charge extra for anything the package covers.",
                "The State Health Agency has directed the hospital to admit your wife without a deposit.",
                "Ask the hospital's Ayushman Mitra desk for the pre-authorisation number; call 14555 if anyone asks for money again.",
            ]],
            ["solved", 5],
        ],
    },
    {
        dept: "health_welfare", cat: "Medicines", sub: "Not available", by: PEOPLE["Kavita Joshi"], days: 10, status: "Under Review",
        text: "Insulin and blood pressure medicines have not been available at the district hospital dispensary in Dehradun for three weeks. Patients are told to buy from outside.",
        thread: [["officer", 3, "The Chief Medical Officer has been asked about the stock position and the pending supply order."]],
    },
    {
        dept: "health_welfare", cat: "Ambulance and emergency", sub: "Ambulance delay", by: PEOPLE["Harpreet Kaur"], days: 18, status: "Investigation",
        urgency: "high",
        text: "We called 108 for my uncle who had chest pain on 18 November. The ambulance took 75 minutes to reach our village 12 km from Ludhiana. We finally took him in a private car.",
        thread: [
            ["officer", 3, "We have requested the GPS log of the call from the ambulance service provider."],
        ],
    },
    {
        dept: "health_welfare", cat: "Staff behaviour", sub: "Bribe demanded", by: PEOPLE["Arvind Reddy"], days: 4, status: "Complaint Filed",
        text: "A ward attendant at the government hospital asked us for Rs 500 to give my mother a bed in the general ward on 1 December, and said otherwise we would have to wait.",
        thread: [],
    },

    // ---- Personnel and training ----
    {
        dept: "personnel_training", cat: "Central government pension", sub: "Pension not started", by: PEOPLE["Deepa Menon"], days: 31, status: "Investigation",
        text: "My father retired from a central government office on 31 July. His pension payment order has not been issued and he has received no pension for four months.",
        thread: [
            ["officer", 4, "The pension papers were forwarded to the Pay and Accounts Office on 9 September. We have asked why the PPO is pending."],
        ],
    },
    {
        dept: "personnel_training", cat: "Recruitment and exams", sub: "Result delayed", by: PEOPLE["Ankit Mishra"], days: 58, status: "Resolution Provided",
        text: "The final result of the departmental exam held in June has not been declared, while the notice said results would come in six weeks.",
        thread: [
            ["guidance", 6, [
                "The result was declared on 15 October and is on the commission's website under Results.",
                "Mark sheets can be downloaded with your roll number from 20 October.",
            ]],
            ["solved", 7],
        ],
    },
    {
        dept: "personnel_training", cat: "Service matters", sub: "Pay fixation", by: PEOPLE["Kavita Joshi"], days: 9, status: "Under Review",
        text: "My pay after promotion in April was fixed one level lower than my batchmates promoted on the same date. My representation to the office has had no reply.",
        thread: [["officer", 3, "We have asked your office to send the pay fixation statement and the reply to your representation."]],
    },
];

function randomPassword() {
    return bcrypt.hash(crypto.randomBytes(32).toString("hex"), 10);
}

// A moment `days` before now, at a believable time of day, never in the future.
function moment(now, days) {
    const date = new Date(now.getTime() - days * DAY_MS);
    if (Number.isInteger(days)) date.setHours(10 + (Math.abs(Math.round(days * 7)) % 8), (Math.round(days * 13)) % 60, 0, 0);
    return new Date(Math.min(date.getTime(), now.getTime() - 60 * 60 * 1000));
}

// Removes everything a previous run created, and nothing else.
async function removeDemo() {
    const codes = await Grievance.find({ complainantEmail: DEMO_EMAILS }).distinct("grievanceCode");
    await Message.deleteMany({ grievanceCode: { $in: codes } });
    await Grievance.deleteMany({ complainantEmail: DEMO_EMAILS });
    await User.deleteMany({ email: DEMO_EMAILS });
    await Staff.deleteMany({ email: DEMO_EMAILS });
    const bucket = uploadsBucket();
    const files = await bucket.find({ "metadata.uploadedBy": DEMO_EMAILS }).toArray();
    for (const file of files) await bucket.delete(file._id);
    return codes.length;
}

async function storeFile(name, owner) {
    const kind = name.endsWith(".pdf") ? "application/pdf" : "image/png";
    const fileName = storedFileName(name);
    const buffer = fs.readFileSync(path.join(__dirname, "demo-files", name));
    await new Promise((resolve, reject) => {
        uploadsBucket().openUploadStream(fileName, {
            metadata: { contentType: kind, originalName: name, uploadedBy: owner.email, attached: true },
        }).on("finish", resolve).on("error", reject).end(buffer);
    });
    return { fileName, originalName: name, kind, size: buffer.length };
}

// Builds one grievance and its messages from a CASES entry.
async function build(item, now) {
    const department = DEPARTMENT[item.dept];
    const officer = OFFICERS[item.dept];
    const filed = moment(now, item.days);
    const after = (days) => new Date(Math.min(filed.getTime() + days * DAY_MS, now.getTime() - 30 * 60 * 1000));
    const code = `GRV-${filed.getTime()}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;

    const history = [{ status: "Complaint Filed", byName: item.by.name, at: filed }];
    if (item.status !== "Complaint Filed") {
        const review = Math.min(1, (item.thread[0]?.[1] ?? 1) * 0.8);
        history.push(item.status === "Rejected"
            ? { status: "Rejected", byName: officer, at: after(1) }
            : { status: "Under Review", byName: officer, at: after(review) });
    }
    if (item.status === "Investigation") history.push({ status: "Investigation", byName: officer, at: after(Math.min(2, item.days / 2)) });

    const messages = [];
    let feedback = null;
    let awaitingFeedback = false;
    for (const [kind, day, content] of item.thread) {
        const at = after(day);
        // Anything from the last two days is still unread by the other side.
        const fresh = now - at < 2 * DAY_MS;
        const fromOfficer = kind === "officer" || kind === "guidance";
        const message = {
            grievanceCode: code,
            department: department.name,
            sender: fromOfficer ? "officer" : "citizen",
            authorName: fromOfficer ? officer : item.by.name,
            kind: kind === "guidance" || kind === "reopen" ? kind : "message",
            body: kind === "guidance" ? content.join("\n") : kind === "solved" ? "This solved it"
                : kind === "reopen" ? "Still not solved" : content,
            steps: kind === "guidance" ? content : [],
            createdAt: at,
            readByOfficerAt: fromOfficer || !fresh ? at : null,
            readByCitizenAt: !fromOfficer || !fresh ? at : null,
        };
        messages.push(message);
        if (kind === "guidance") {
            history.push({ status: "Resolution Provided", byName: officer, at });
            awaitingFeedback = true;
            feedback = null;
        }
        if (kind === "solved" || kind === "reopen") {
            awaitingFeedback = false;
            feedback = kind;
        }
        if (kind === "reopen") history.push({ status: "Under Review", byName: item.by.name, at });
    }

    const spam = assessSpam(item.text);
    const attachments = [];
    for (const name of item.files || []) attachments.push(await storeFile(name, item.by));
    const last = history.at(-1).at;
    const grievance = new Grievance({
        grievanceCode: code,
        complainantName: item.by.name,
        complainantEmail: item.by.email,
        dateOfReceipt: filed,
        department: department.name,
        category: item.cat,
        subcategory: item.sub,
        description: item.text,
        isSpam: spam.spam,
        spamScore: spam.probability,
        spamReasons: spam.reasons,
        // Spam is never assessed; other cases default to medium, closed ones to low.
        urgency: item.urgency || (spam.spam ? undefined : Grievance.CLOSED_STATUSES.includes(item.status) ? "low" : "medium"),
        urgencyReason: item.urgencyReason,
        extractedFacts: item.facts,
        originalDescription: item.facts ? item.text : undefined,
        intakeConfidence: item.facts ? 0.92 : undefined,
        attachments: attachments.length ? attachments : undefined,
        awaitingFeedback: awaitingFeedback || undefined,
        feedback: feedback || undefined,
        currentStatus: item.status,
        statusHistory: history,
        createdAt: filed,
        updatedAt: messages.length ? new Date(Math.max(last, messages.at(-1).createdAt)) : last,
    });
    await grievance.validate();
    if (history.at(-1).status !== item.status) throw new Error(`${item.dept} case ends as ${history.at(-1).status}, expected ${item.status}.`);
    return { grievance: grievance.toObject(), messages };
}

async function embedAll(grievances) {
    if (!process.env.GEMINI_API_KEY) {
        console.log("No GEMINI_API_KEY: skipped embeddings. Run `npm run backfill-cases` later for Similar cases.");
        return;
    }
    try {
        for (let start = 0; start < grievances.length; start += EMBED_BATCH) {
            if (start) await new Promise((resolve) => setTimeout(resolve, EMBED_PAUSE_MS));
            const batch = grievances.slice(start, start + EMBED_BATCH);
            const values = await vectors(batch);
            await Grievance.bulkWrite(batch.map((grievance, i) => ({
                updateOne: { filter: { _id: grievance._id }, update: { $set: { embedding: values[i], embeddingModel: model() } }, timestamps: false },
            })));
            console.log(`Embedded ${Math.min(start + EMBED_BATCH, grievances.length)} of ${grievances.length} cases.`);
        }
    } catch (error) {
        console.warn(`Embeddings stopped (${error.status || error.name}). Run \`npm run backfill-cases\` to finish them.`);
    }
}

async function main() {
    if (!process.env.MONGO_URI) throw new Error("MONGO_URI is not set in .env.local.");
    await mongoose.connect(process.env.MONGO_URI);
    const removed = await removeDemo();
    if (removed) console.log(`Removed ${removed} grievances from an earlier demo.`);

    await User.create({ ...DEMO_CITIZEN, password: await randomPassword(), demo: true });
    await Staff.create({ ...DEMO_OFFICER, password: await randomPassword(), demo: true });

    const now = new Date();
    const built = [];
    for (const item of CASES) built.push(await build(item, now));
    const grievances = built.map((entry) => entry.grievance);
    // Inserted directly so the backdated createdAt and updatedAt are kept.
    await Grievance.collection.insertMany(grievances);
    await Message.insertMany(built.flatMap((entry) => entry.messages));
    console.log(`Created the demo citizen, the demo officer and ${grievances.length} grievances `
        + `(${grievances.filter((g) => g.isSpam).length} flagged as possible spam).`);

    await embedAll(grievances);
}

main()
    .catch((error) => { console.error(`Demo seed failed: ${error.message}`); process.exitCode = 1; })
    .finally(() => mongoose.disconnect());
