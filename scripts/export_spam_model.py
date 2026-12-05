"""Export the spam model (model.pkl) to JSON for the Node backend.

Dev-only: needs Python with scikit-learn 1.6.1 (the version that saved the
pickle). Re-run after retraining model.pkl:

    python3 -m venv /tmp/spam-export && /tmp/spam-export/bin/pip install scikit-learn==1.6.1
    /tmp/spam-export/bin/python scripts/export_spam_model.py

Writes backend/spam-model.json (used by backend/utils/spam.js) and
backend/test/spam-fixtures.json (sklearn's answers, checked by the tests).
"""

import json
import pickle
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

# Texts the JS port must classify exactly as sklearn does.
FIXTURES = [
    "The water supply in my ward has been cut for 5 days, please fix the pipeline.",
    "My speed post article was not delivered for two weeks.",
    "Pension has not been credited to my bank account since March.",
    "The ATM swallowed my debit card and the branch is not responding.",
    "Income tax refund for assessment year 2025-26 is still pending.",
    "PAN card correction request submitted three months ago, no update.",
    "Mobile network coverage is very poor in our village.",
    "Broadband connection has been down since last Monday.",
    "My EPF withdrawal claim was rejected without any reason.",
    "Employer has not paid wages for the last two months.",
    "The government hospital has no doctors available at night.",
    "Medicines are out of stock at the primary health centre.",
    "Street lights on our road have not worked for a month.",
    "Garbage is not collected regularly in sector 12.",
    "PMAY housing subsidy has not been released after approval.",
    "The recruitment exam result has been delayed by six months.",
    "Money order sent to my mother never reached her.",
    "Sewage is overflowing near the school gate.",
    "Officials at the counter are rude and demand bribes.",
    "Ration card application pending for one year.",
    "buy cheap watches click here win free money lottery",
    "Congratulations! You have won a free iPhone, click the link to claim now",
    "Earn 5000 rupees daily from home, limited offer, call now",
    "FREE FREE FREE limited time offer winner winner",
    "asdf asdf qwerty",
    "hello",
    "test test test",
    "Win cash prizes now!!! Visit our website for exclusive deals",
    "URGENT: your account will be blocked, send OTP immediately",
    "Get loan approved instantly without documents, apply today",
    "click here click here click here",
    "lottery jackpot prize claim",
    "cheap viagra pills online pharmacy",
    "follow me on instagram for giveaways",
    "This is spam",
    "मेरे क्षेत्र में पिछले पांच दिनों से पानी की आपूर्ति बंद है।",
    "डाकघर ने मेरा पार्सल नहीं पहुंचाया।",
    "मेरी पेंशन तीन महीने से नहीं आई है।",
    "बिजली का बिल गलत आया है, कृपया सुधारें।",
    "अस्पताल में डॉक्टर उपलब्ध नहीं हैं।",
    "Mera ration card abhi tak nahi bana hai",
    "Sadak par bahut gaddhe hain, kripya marammat karein",
    "Please help, my scholarship amount has not been received.",
    "Bank charged me twice for the same transaction.",
    "Passport verification is pending at the police station for 2 months.",
    "The post office savings account interest was not credited.",
    "My telephone bill shows calls I never made.",
    "Number porting request is stuck for 10 days.",
    "Tax notice received for income I never earned.",
    "Training programme certificate not issued after completion.",
    "Ambulance did not arrive after calling 108.",
    "Drainage work left incomplete and the road is dug up.",
    "Contractor is using poor quality material in the building.",
    "",
    "a",
    "123 456",
    "WATER WATER WATER",
    "dear sir madam kindly do the needful",
    "Visit www.example.com for free gifts and offers",
    "Respected officer, I request action on my long pending complaint.",
]


def main():
    # Unpickling runs code from the file, so this only ever loads the project's
    # own checked-in model. The backend reads the JSON export, never a pickle.
    with open(ROOT / "scripts" / "model.pkl", "rb") as handle:
        model = pickle.load(handle)
    tfidf = model.named_steps["tfidf"]
    nb = model.named_steps["classifier"]
    params = tfidf.get_params()
    expected = {
        "analyzer": "word", "lowercase": True, "ngram_range": (1, 1), "norm": "l2", "binary": False,
        "smooth_idf": True, "sublinear_tf": False, "use_idf": True, "stop_words": None,
        "token_pattern": r"(?u)\b\w\w+\b", "strip_accents": None, "preprocessor": None, "tokenizer": None,
    }
    for key, value in expected.items():
        if params[key] != value:
            raise SystemExit(f"The JS port assumes {key}={value!r}, but the model has {params[key]!r}.")

    vocabulary = {word: int(index) for word, index in tfidf.vocabulary_.items()}
    spec = {
        "description": "TF-IDF + MultinomialNB spam model exported from scripts/model.pkl by scripts/export_spam_model.py",
        "vocabulary": vocabulary,
        "idf": [float(v) for v in tfidf.idf_],
        "classes": [int(c) for c in nb.classes_],
        "classLogPrior": [float(v) for v in nb.class_log_prior_],
        "featureLogProb": [[float(v) for v in row] for row in nb.feature_log_prob_],
    }
    (ROOT / "backend" / "spam-model.json").write_text(json.dumps(spec, ensure_ascii=False, separators=(",", ":")))

    probabilities = model.predict_proba(FIXTURES)
    fixtures = [
        {"text": text, "spam": bool(model.predict([text])[0] == 1), "spamProbability": float(prob[list(nb.classes_).index(1)])}
        for text, prob in zip(FIXTURES, probabilities)
    ]
    (ROOT / "backend" / "test" / "spam-fixtures.json").write_text(json.dumps(fixtures, ensure_ascii=False, indent=1))
    print(f"Exported {len(vocabulary)} terms and {len(fixtures)} fixtures "
          f"({sum(f['spam'] for f in fixtures)} spam).")


if __name__ == "__main__":
    main()
