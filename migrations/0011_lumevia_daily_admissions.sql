CREATE TABLE IF NOT EXISTS lumevia_daily_admissions (day TEXT NOT NULL, mode TEXT NOT NULL CHECK(mode IN ('demo','studio')), requests INTEGER NOT NULL CHECK(requests>=0), PRIMARY KEY(day,mode));
