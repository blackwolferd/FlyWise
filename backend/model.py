"""Flight delay model (scikit-learn).

Trains three classifiers to predict whether a flight departs more than 15 minutes late:
  * Logistic Regression  – used in the app, because each feature's contribution is exact and explainable
  * Random Forest        – compared on the Model page
  * Gradient Boosting    – compared on the Model page (XGBoost-style boosted trees)

PROTOTYPE NOTE: until the team downloads a real historical delay dataset, the models are trained on
20,000 SYNTHETIC flight records generated from realistic delay patterns (peak hours, congestion,
weather, airline punctuality). Replace `make_training_data()` with the real dataset loader later;
the rest of the pipeline stays the same.
"""
import os
import pickle
import time

import numpy as np
from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score, precision_score, recall_score, roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

FEATURES = ["dep_load", "orig_cong", "dest_cong", "weather", "airline_ontime", "weekend", "stops", "late_day", "distance"]
PATH = os.path.join(os.path.dirname(__file__), "model.pkl")
VERSION = 3


def make_training_data(n=20000, seed=7):
    rng = np.random.default_rng(seed)
    hour = rng.integers(0, 24, n)
    m = np.exp(-((hour - 7.5) ** 2) / 5); e = np.exp(-((hour - 19.5) ** 2) / 6); mid = .45 * np.exp(-((hour - 13) ** 2) / 10)
    dep_load = np.minimum(1, .12 + .88 * np.maximum.reduce([m, e, mid]))
    orig = rng.uniform(.38, .93, n); dest = rng.uniform(.38, .93, n)
    weather = rng.choice([0, 0, 0, .05, .25, .5, .7, .8, 1.2, 1.5], n) + rng.normal(0, .05, n).clip(0)
    ontime = rng.choice([.66, .72, .75, .78, .80, .82, .84, .85, .86, .88], n)
    weekend = (rng.integers(0, 7, n) >= 5).astype(float)
    stops = (rng.random(n) < .2).astype(float)
    late = np.clip((hour - 16) / 7, 0, 1)
    dist = rng.uniform(.3, 9, n)
    logit = (-1.35 + 1.9 * (dep_load - .45) + 1.7 * (orig - .62) + .8 * (dest - .62) + 1.25 * weather
             + 4.6 * (.8 - ontime) + .35 * weekend + .5 * stops + .55 * late + .03 * dist
             + .9 * weather * dep_load + rng.normal(0, .55, n))
    y = (rng.random(n) < 1 / (1 + np.exp(-logit))).astype(int)
    X = np.column_stack([dep_load, orig, dest, weather, ontime, weekend, stops, late, dist])
    return X, y


def _train():
    X, y = make_training_data()
    Xtr, Xte, ytr, yte = train_test_split(X, y, test_size=.25, random_state=42, stratify=y)
    models = {
        "Logistic Regression": make_pipeline(StandardScaler(), LogisticRegression(max_iter=500)),
        "Random Forest": RandomForestClassifier(n_estimators=150, max_depth=10, min_samples_leaf=20, n_jobs=-1, random_state=42),
        "Gradient Boosting": HistGradientBoostingClassifier(max_iter=200, learning_rate=.08, random_state=42),
    }
    metrics = []
    for name, mdl in models.items():
        t = time.time(); mdl.fit(Xtr, ytr); secs = time.time() - t
        p = mdl.predict_proba(Xte)[:, 1]; yh = (p >= .5).astype(int)
        metrics.append(dict(model=name, accuracy=round(accuracy_score(yte, yh), 3), precision=round(precision_score(yte, yh), 3),
                            recall=round(recall_score(yte, yh), 3), f1=round(f1_score(yte, yh), 3),
                            roc_auc=round(roc_auc_score(yte, p), 3), train_seconds=round(secs, 2)))
    rf = models["Random Forest"]
    importance = sorted(zip(FEATURES, rf.feature_importances_.round(3).tolist()), key=lambda x: -x[1])
    return dict(version=VERSION, lr=models["Logistic Regression"], metrics=metrics, importance=importance,
                n_train=len(ytr), n_test=len(yte), delay_rate=round(float(y.mean()), 3),
                trained_at=time.strftime("%Y-%m-%d %H:%M"))


_bundle = None


def bundle():
    global _bundle
    if _bundle is None:
        if os.path.exists(PATH):
            try:
                with open(PATH, "rb") as f:
                    b = pickle.load(f)
                if b.get("version") == VERSION:
                    _bundle = b
            except Exception:
                pass
        if _bundle is None:
            _bundle = _train()
            try:
                with open(PATH, "wb") as f:
                    pickle.dump(_bundle, f)
            except OSError:
                pass
    return _bundle


def predict(features: dict):
    """Probability of a >15 min delay plus each feature's contribution in log-odds (exact for this model)."""
    lr = bundle()["lr"]
    x = np.array([[features[k] for k in FEATURES]], dtype=float)
    scaler, clf = lr.named_steps["standardscaler"], lr.named_steps["logisticregression"]
    z = (x - scaler.mean_) / scaler.scale_
    contrib = (z * clf.coef_)[0]
    p = float(lr.predict_proba(x)[0, 1])
    return p, dict(zip(FEATURES, contrib.round(3).tolist())), float(clf.intercept_[0])


def info():
    b = bundle()
    return dict(metrics=b["metrics"], importance=b["importance"], n_train=b["n_train"], n_test=b["n_test"],
                delay_rate=b["delay_rate"], trained_at=b["trained_at"], features=FEATURES,
                data_note="Trained on 20,000 synthetic flight records (prototype). Replace with a real historical delay dataset.",
                used_in_app="Logistic Regression (explainable contributions)")
