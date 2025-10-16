Time Series CSV Ingestion App

This project is a full-stack web application that allows users to upload and ingest multiple time-series CSV files into a PostgreSQL database. Each CSV is streamed efficiently on the backend, converted into a normalized long/tidy schema, globally deduplicated, and summarized in a simple React interface. It is designed for reliability, low memory usage, and clean data ingestion.

To install the application, first navigate into it:

cd timeseries-app


Then build and start the stack using Docker Compose:

docker compose up --build


This command automatically starts three containers: PostgreSQL (the database), Node.js (the API server), and React (the client application). Once the build finishes, you can open the web app in your browser at http://localhost:5173
.

To completely remove all containers, images, and volumes and start from a clean slate, run:

docker compose down --rmi all -v


This command stops all running containers, removes them along with any associated images and networks, and deletes the Postgres volume containing all data. Rebuild the environment afterwards with:

docker compose up --build


The application is built with React and Vite for the frontend, Node.js and Express for the backend, and PostgreSQL for persistent storage. Docker Compose manages orchestration and networking between services. The backend uses streaming ingestion, batched inserts, and global deduplication via a unique B-tree index on (ts, measure, float_value, source) to ensure idempotent uploads. The frontend provides a simple interface for uploading CSVs and viewing an ingestion summary with dataset and total row counts.