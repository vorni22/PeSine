import { app } from './app.js';
import { config } from './config.js';
import { loadTimetable } from './timetable/timetable.js';

await loadTimetable();
app.listen(config.port, () => console.log(`API on http://localhost:${config.port}`));
