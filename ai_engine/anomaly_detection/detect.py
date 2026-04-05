from __future__ import annotations

import numpy as np
from sklearn.ensemble import IsolationForest


def detect_anomalies(features: list[list[float]]) -> list[int]:
    if not features:
        return []

    model = IsolationForest(contamination=0.1, random_state=42)
    array_data = np.array(features)
    predictions = model.fit_predict(array_data)

    # IsolationForest returns -1 for anomalies and 1 for normal points.
    return [1 if value == -1 else 0 for value in predictions]
