"""An in-memory stand-in for the parts of the Supabase client the services use."""
import copy
import uuid
from datetime import datetime, timezone
from types import SimpleNamespace

PRIMARY_KEYS = {"menu_items": "item_id", "orders": "order_id", "call_logs": "id", "faqs": "id"}


class FakeQuery:
    def __init__(self, db, name):
        self.db, self.name = db, name
        self.action, self.payload = "select", None
        self.filters, self.sort, self.wants_count = [], None, False

    def select(self, *_columns, count=None):
        self.wants_count = count is not None
        return self

    def insert(self, payload):
        self.action, self.payload = "insert", payload
        return self

    def upsert(self, payload):
        self.action, self.payload = "upsert", payload
        return self

    def update(self, payload):
        self.action, self.payload = "update", payload
        return self

    def delete(self):
        self.action = "delete"
        return self

    def _where(self, test):
        self.filters.append(test)
        return self

    def eq(self, column, value):
        return self._where(lambda row: row.get(column) == value)

    def in_(self, column, values):
        return self._where(lambda row: row.get(column) in values)

    def gt(self, column, value):
        return self._where(lambda row: row[column] > value)

    def gte(self, column, value):
        return self._where(lambda row: row[column] >= value)

    def lte(self, column, value):
        return self._where(lambda row: row[column] <= value)

    def order(self, column, desc=False):
        self.sort = (column, desc)
        return self

    def execute(self):
        self.db.calls.append((self.name, self.action))
        if (self.name, self.action) in self.db.broken:
            raise ConnectionError("connection refused")
        rows = self.db.tables[self.name]
        key = PRIMARY_KEYS[self.name]
        hits = [row for row in rows if all(test(row) for test in self.filters)]

        if self.action in ("insert", "upsert"):
            hits = []
            for record in self.payload if isinstance(self.payload, list) else [self.payload]:
                now = datetime.now(timezone.utc).isoformat()
                row = {key: str(uuid.uuid4()), "created_at": now, **copy.deepcopy(record)}
                if self.action == "upsert":
                    rows[:] = [r for r in rows if r[key] != row[key]]
                rows.append(row)
                hits.append(row)
        elif self.action == "update":
            for row in hits:
                row.update(self.payload)
        elif self.action == "delete":
            rows[:] = [row for row in rows if row not in hits]

        if self.sort:
            hits.sort(key=lambda row: row[self.sort[0]], reverse=self.sort[1])
        return SimpleNamespace(data=copy.deepcopy(hits), count=len(hits) if self.wants_count else None)


class FakeSupabase:
    def __init__(self):
        self.tables = {name: [] for name in PRIMARY_KEYS}
        self.broken = set()
        self.calls = []

    def table(self, name):
        return FakeQuery(self, name)
