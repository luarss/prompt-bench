import io
import json
import sys
import unittest
from pathlib import Path


def run_suite(tests_dir: Path) -> dict:
    sys.path.insert(0, str(Path.cwd()))
    loader = unittest.TestLoader()
    suite = loader.discover(start_dir=str(tests_dir), top_level_dir=str(tests_dir))
    log = io.StringIO()
    result = unittest.TextTestRunner(stream=log, verbosity=2).run(suite)
    failed = len(result.failures) + len(result.errors) + len(result.unexpectedSuccesses)
    return {
        "total": result.testsRun,
        "passed": result.testsRun - failed - len(result.skipped),
        "failed_tests": [str(test) for test, _ in result.failures + result.errors],
        "log": log.getvalue(),
    }


def main() -> int:
    tests_dir = Path(sys.argv[1]).resolve()
    summary = run_suite(tests_dir)
    sys.stderr.write(summary.pop("log"))
    print(json.dumps(summary))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
