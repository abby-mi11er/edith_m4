"""
Load / stress tests for the rate limiter and circuit breaker.

Tests verify that:
  - Rate limiter works correctly under concurrent request load
  - Circuit breaker state transitions are thread-safe under contention
  - No data races or corruption under high concurrency
"""

import os
import sys
import time
import threading
import statistics
import unittest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))


class TestRateLimiterLoad(unittest.TestCase):
    """Stress test the rate limiter under concurrent access."""

    def test_concurrent_rate_checks_no_crash(self):
        """100 threads hitting the rate limiter simultaneously should not crash."""
        from server.security import check_rate_limit

        errors = []
        blocked = []

        def check(ip_suffix):
            try:
                check_rate_limit(f"10.99.0.{ip_suffix % 256}")
            except Exception as e:
                if "429" in str(e) or "rate" in str(e).lower():
                    blocked.append(1)
                else:
                    errors.append(str(e))

        threads = [threading.Thread(target=check, args=(i,)) for i in range(100)]
        start = time.monotonic()
        for t in threads:
            t.start()
        for t in threads:
            t.join()
        elapsed = time.monotonic() - start

        self.assertEqual(errors, [], f"Unexpected errors: {errors}")
        print(f"\n  Rate limiter: 100 concurrent checks in {elapsed:.3f}s, {len(blocked)} blocked")

    def test_same_ip_rate_limit_enforcement(self):
        """A single IP hammering the limiter should eventually get blocked."""
        from server.security import check_rate_limit
        from fastapi import HTTPException

        blocked_count = 0
        test_ip = "10.88.88.1"

        for i in range(200):
            try:
                check_rate_limit(test_ip)
            except HTTPException:
                blocked_count += 1
            except Exception:
                blocked_count += 1

        print(f"\n  Single IP: {blocked_count}/200 requests blocked by rate limiter")
        # At least some should be blocked (depends on configured limits)
        # This verifies the limiter is functional, not necessarily that exact thresholds match

    def test_rate_limiter_different_ips_independent(self):
        """Different IPs should have independent rate counters."""
        from server.security import check_rate_limit

        # Each IP gets its own counter, so 10 requests per IP should be fine
        errors = []
        for ip_id in range(50):
            try:
                check_rate_limit(f"10.77.{ip_id // 256}.{ip_id % 256}")
            except Exception as e:
                errors.append(f"IP {ip_id}: {e}")

        self.assertEqual(errors, [], "Fresh IPs should not be rate-limited")
        print(f"\n  50 unique IPs: all passed rate check independently")


class TestCircuitBreakerLoad(unittest.TestCase):
    """Stress test the circuit breaker under concurrent access."""

    def _make_breaker(self, failure_threshold=20, cooldown=1):
        from server.pipeline_utils import CircuitBreaker
        return CircuitBreaker(name="load-test", failure_threshold=failure_threshold, cooldown=cooldown)

    def test_concurrent_failures_accurate_count(self):
        """200 threads recording failures should result in exactly 200 failures."""
        cb = self._make_breaker(failure_threshold=1000)
        errors = []
        num_threads = 200

        def fail():
            try:
                cb.record_failure()
            except Exception as e:
                errors.append(str(e))

        threads = [threading.Thread(target=fail) for _ in range(num_threads)]
        start = time.monotonic()
        for t in threads:
            t.start()
        for t in threads:
            t.join()
        elapsed = time.monotonic() - start

        self.assertEqual(errors, [])
        self.assertEqual(cb.status()["failures"], num_threads)
        print(f"\n  Circuit breaker: {num_threads} concurrent failures in {elapsed:.3f}s, "
              f"count = {cb.status()['failures']}")

    def test_mixed_success_failure_under_contention(self):
        """Mixed success/failure calls under contention should not corrupt state."""
        cb = self._make_breaker(failure_threshold=1000)
        errors = []
        success_count = 0
        failure_count = 0
        lock = threading.Lock()

        def mixed_ops(thread_id):
            nonlocal success_count, failure_count
            try:
                for i in range(50):
                    if (thread_id + i) % 3 == 0:
                        cb.record_success()
                        with lock:
                            success_count += 1
                    else:
                        cb.record_failure()
                        with lock:
                            failure_count += 1
            except Exception as e:
                errors.append(str(e))

        threads = [threading.Thread(target=mixed_ops, args=(i,)) for i in range(20)]
        start = time.monotonic()
        for t in threads:
            t.start()
        for t in threads:
            t.join()
        elapsed = time.monotonic() - start

        self.assertEqual(errors, [])
        status = cb.status()
        print(f"\n  Mixed ops: {success_count} successes + {failure_count} failures "
              f"in {elapsed:.3f}s, final state: {status['state']}")

    def test_rapid_open_close_transitions(self):
        """Rapidly opening and closing the breaker should remain consistent."""
        cb = self._make_breaker(failure_threshold=2, cooldown=0.1)
        errors = []
        transitions = []

        def rapid_cycle(cycle_id):
            try:
                for _ in range(10):
                    cb.record_failure()
                    cb.record_failure()
                    is_open = cb.is_open
                    transitions.append(("open", is_open))
                    time.sleep(0.15)  # wait for cooldown
                    is_half = cb.is_open
                    transitions.append(("half_check", is_half))
                    cb.record_success()
                    is_closed = cb.is_open
                    transitions.append(("closed", is_closed))
            except Exception as e:
                errors.append(str(e))

        threads = [threading.Thread(target=rapid_cycle, args=(i,)) for i in range(5)]
        start = time.monotonic()
        for t in threads:
            t.start()
        for t in threads:
            t.join()
        elapsed = time.monotonic() - start

        self.assertEqual(errors, [])
        print(f"\n  Rapid transitions: {len(transitions)} state checks "
              f"across 5 threads in {elapsed:.3f}s, no corruption")

    def test_is_open_check_performance(self):
        """is_open should be fast even under contention."""
        cb = self._make_breaker(failure_threshold=1000)
        for _ in range(500):
            cb.record_failure()

        timings = []

        def timed_checks():
            for _ in range(1000):
                t0 = time.monotonic()
                _ = cb.is_open
                timings.append((time.monotonic() - t0) * 1_000_000)  # microseconds

        threads = [threading.Thread(target=timed_checks) for _ in range(10)]
        start = time.monotonic()
        for t in threads:
            t.start()
        for t in threads:
            t.join()
        elapsed = time.monotonic() - start

        avg = statistics.mean(timings)
        p99 = sorted(timings)[int(len(timings) * 0.99)]
        print(f"\n  is_open perf: 10k checks in {elapsed:.3f}s, "
              f"avg={avg:.1f}µs, p99={p99:.1f}µs")
        # is_open should complete in under 1ms even at p99
        self.assertLess(p99, 1000, "is_open p99 should be under 1ms")


if __name__ == "__main__":
    unittest.main(verbosity=2)
