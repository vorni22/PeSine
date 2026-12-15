-- PeSine database schema (PostgreSQL + PostGIS).
-- Times are seconds since midnight of the service day; GTFS allows values past 24:00.

CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS timetable_versions (
  id         serial PRIMARY KEY,
  name       varchar(20) NOT NULL UNIQUE,
  valid_from date,
  valid_to   date,
  is_active  boolean NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS stations (
  id           serial PRIMARY KEY,
  gtfs_stop_id varchar(20) NOT NULL UNIQUE,
  name         varchar(100) NOT NULL,
  county       varchar(50),
  geom         geometry(Point, 4326) NOT NULL
);
CREATE INDEX IF NOT EXISTS stations_geom_idx ON stations USING gist (geom);

CREATE TABLE IF NOT EXISTS counties (
  id              serial PRIMARY KEY,
  code            varchar(2) NOT NULL UNIQUE,
  name            varchar(50) NOT NULL,
  shape_name      varchar(50) NOT NULL UNIQUE,
  seat            varchar(50) NOT NULL,
  seat_station_id int REFERENCES stations (id) ON DELETE SET NULL,
  geom            geometry(MultiPolygon, 4326) NOT NULL
);
CREATE INDEX IF NOT EXISTS counties_geom_idx ON counties USING gist (geom);

CREATE TABLE IF NOT EXISTS shapes (
  id            serial PRIMARY KEY,
  gtfs_shape_id varchar(50) NOT NULL UNIQUE,
  length_m      double precision NOT NULL,
  geom          geometry(LineString, 4326) NOT NULL
);

CREATE TABLE IF NOT EXISTS trips (
  id           serial PRIMARY KEY,
  version_id   int NOT NULL REFERENCES timetable_versions (id) ON DELETE CASCADE,
  gtfs_trip_id varchar(50) NOT NULL UNIQUE,
  train_number varchar(10) NOT NULL,
  category     varchar(5),
  operator     varchar(50),
  days_of_week char(7) CHECK (days_of_week ~ '^[01]{7}$'),
  shape_id     int REFERENCES shapes (id)
);
CREATE INDEX IF NOT EXISTS trips_version_idx ON trips (version_id);

-- Exact running dates (the feed has no weekly calendar).
CREATE TABLE IF NOT EXISTS trip_dates (
  trip_id      int NOT NULL REFERENCES trips (id) ON DELETE CASCADE,
  service_date date NOT NULL,
  PRIMARY KEY (trip_id, service_date)
);
CREATE INDEX IF NOT EXISTS trip_dates_date_idx ON trip_dates (service_date);

CREATE TABLE IF NOT EXISTS stop_times (
  id            serial PRIMARY KEY,
  trip_id       int NOT NULL REFERENCES trips (id) ON DELETE CASCADE,
  station_id    int NOT NULL REFERENCES stations (id),
  stop_sequence int NOT NULL,
  arrival_sec   int,
  departure_sec int,
  shape_dist    double precision,
  UNIQUE (trip_id, stop_sequence)
);
CREATE INDEX IF NOT EXISTS stop_times_station_idx ON stop_times (station_id, departure_sec);

CREATE TABLE IF NOT EXISTS users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         varchar(254) NOT NULL UNIQUE,
  password_hash varchar NOT NULL,
  name          varchar(50),
  role          varchar(13) NOT NULL DEFAULT 'utilizator'
                CHECK (role IN ('utilizator', 'administrator')),
  created_at    timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS favorite_stations (
  user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  station_id int NOT NULL REFERENCES stations (id) ON DELETE CASCADE,
  created_at timestamp NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, station_id)
);

CREATE TABLE IF NOT EXISTS reports (
  id          serial PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  trip_id     int REFERENCES trips (id) ON DELETE SET NULL,
  station_id  int REFERENCES stations (id) ON DELETE SET NULL,
  type        varchar(20) NOT NULL CHECK (type IN ('intarziere', 'aglomeratie', 'facilitati')),
  delay_min   int CHECK (delay_min BETWEEN 0 AND 1440),
  description text,
  status      varchar(20) NOT NULL DEFAULT 'in_asteptare'
              CHECK (status IN ('in_asteptare', 'aprobat', 'respins')),
  created_at  timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS reports_status_idx ON reports (status);
