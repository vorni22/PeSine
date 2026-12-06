-- PeSine database schema (PostgreSQL + PostGIS).
-- Times are seconds since midnight; GTFS allows values past 24:00 for night trains.

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE timetable_versions (
  id         serial PRIMARY KEY,
  name       varchar(20) NOT NULL UNIQUE,
  valid_from date,
  valid_to   date,
  is_active  boolean NOT NULL DEFAULT false
);

-- At most one active timetable.
CREATE UNIQUE INDEX timetable_versions_one_active ON timetable_versions (is_active) WHERE is_active;

CREATE TABLE trips (
  id           serial PRIMARY KEY,
  version_id   int NOT NULL REFERENCES timetable_versions (id) ON DELETE CASCADE,
  train_number varchar(10) NOT NULL,
  category     varchar(5),
  operator     varchar(50),
  days_of_week char(7) CHECK (days_of_week ~ '^[01]{7}$')
);

CREATE INDEX trips_version_idx ON trips (version_id);
CREATE INDEX trips_train_number_idx ON trips (train_number);

CREATE TABLE stations (
  id           serial PRIMARY KEY,
  gtfs_stop_id varchar NOT NULL UNIQUE,
  name         varchar(100) NOT NULL,
  county       varchar(50),
  geom         geometry(Point, 4326) NOT NULL
);

CREATE INDEX stations_geom_idx ON stations USING gist (geom);
CREATE INDEX stations_name_idx ON stations (lower(name));

CREATE TABLE stop_times (
  id            serial PRIMARY KEY,
  trip_id       int NOT NULL REFERENCES trips (id) ON DELETE CASCADE,
  station_id    int NOT NULL REFERENCES stations (id),
  stop_sequence int NOT NULL,
  arrival_sec   int CHECK (arrival_sec >= 0),
  departure_sec int CHECK (departure_sec >= 0),
  UNIQUE (trip_id, stop_sequence)
);

CREATE INDEX stop_times_station_dep_idx ON stop_times (station_id, departure_sec);

CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         varchar(254) NOT NULL UNIQUE,
  password_hash varchar NOT NULL,
  name          varchar(50),
  role          varchar(10) NOT NULL DEFAULT 'utilizator'
                CHECK (role IN ('utilizator', 'administrator')),
  created_at    timestamp NOT NULL DEFAULT now()
);

CREATE TABLE favorite_stations (
  user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  station_id int NOT NULL REFERENCES stations (id) ON DELETE CASCADE,
  created_at timestamp NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, station_id)
);

CREATE TABLE reports (
  id          serial PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  trip_id     int REFERENCES trips (id) ON DELETE SET NULL,
  station_id  int REFERENCES stations (id) ON DELETE SET NULL,
  type        varchar(20) NOT NULL CHECK (type IN ('intarziere', 'aglomeratie', 'facilitati')),
  delay_min   int CHECK (delay_min >= 0),
  description text,
  status      varchar(20) NOT NULL DEFAULT 'in_asteptare'
              CHECK (status IN ('in_asteptare', 'aprobat', 'respins')),
  created_at  timestamp NOT NULL DEFAULT now()
);

CREATE INDEX reports_status_idx ON reports (status);
