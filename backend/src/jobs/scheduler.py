"""
Background job scheduler for TrollHunter.

Handles periodic tasks like PageRank recalculation.
"""
import asyncio
from datetime import datetime
from typing import Callable, Awaitable

from src.scoring.pagerank import run_pagerank_scoring


class Scheduler:
    """Simple async scheduler for background tasks."""

    def __init__(self):
        self._tasks: dict[str, asyncio.Task] = {}
        self._running = False

    async def _run_periodic(
        self,
        name: str,
        func: Callable[[], Awaitable],
        interval_seconds: int,
    ) -> None:
        """Run a task periodically."""
        while self._running:
            try:
                print(f"[Scheduler] Running {name}...")
                start = datetime.utcnow()
                await func()
                elapsed = (datetime.utcnow() - start).total_seconds()
                print(f"[Scheduler] {name} completed in {elapsed:.2f}s")
            except Exception as e:
                print(f"[Scheduler] {name} failed: {e}")

            # Wait for next interval
            await asyncio.sleep(interval_seconds)

    def schedule(
        self,
        name: str,
        func: Callable[[], Awaitable],
        interval_seconds: int,
    ) -> None:
        """Schedule a task to run periodically."""
        if name in self._tasks:
            raise ValueError(f"Task {name} already scheduled")

        task = asyncio.create_task(self._run_periodic(name, func, interval_seconds))
        self._tasks[name] = task

    def start(self) -> None:
        """Start the scheduler."""
        self._running = True
        print("[Scheduler] Started")

    def stop(self) -> None:
        """Stop all scheduled tasks."""
        self._running = False
        for name, task in self._tasks.items():
            task.cancel()
            print(f"[Scheduler] Cancelled {name}")
        self._tasks.clear()
        print("[Scheduler] Stopped")


# Global scheduler instance
scheduler = Scheduler()


async def scheduled_pagerank() -> None:
    """Run PageRank scoring as a scheduled job."""
    try:
        result = await run_pagerank_scoring()
        print(f"[Scheduler] PageRank: updated {result.get('users_updated', 0)} users")
    except Exception as e:
        print(f"[Scheduler] PageRank failed: {e}")
        raise


def start_scheduler(pagerank_interval_hours: int = 1) -> None:
    """
    Initialize and start the background scheduler.

    Args:
        pagerank_interval_hours: How often to run PageRank (default: 1 hour)
    """
    scheduler.start()

    # Schedule PageRank to run periodically
    scheduler.schedule(
        name="pagerank",
        func=scheduled_pagerank,
        interval_seconds=pagerank_interval_hours * 60 * 60,
    )

    print(f"[Scheduler] PageRank scheduled every {pagerank_interval_hours} hour(s)")


def stop_scheduler() -> None:
    """Stop the background scheduler."""
    scheduler.stop()
