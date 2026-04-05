from anomaly_detection.detect import detect_anomalies


def main() -> None:
    sample = [
        [15.0, 2.1, 0.8],
        [14.8, 2.0, 0.9],
        [16.2, 2.3, 0.7],
        [99.0, 20.0, 11.0],
    ]
    print("Anomaly flags:", detect_anomalies(sample))


if __name__ == "__main__":
    main()
