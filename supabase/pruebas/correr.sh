#!/usr/bin/env bash
# Prueba la migración en una base vacía. Usa PGHOST, PGPORT y PGUSER de un Postgres LOCAL: borra y crea la base «erp_prueba».
set -euo pipefail
cd "$(dirname "$0")"
case "${PGHOST:-localhost}" in localhost|127.0.0.1|/*) ;; *) echo "Solo en un Postgres local"; exit 1;; esac
psql -d postgres -qc 'drop database if exists erp_prueba' -c 'create database erp_prueba'
psql -d erp_prueba -qAt -v ON_ERROR_STOP=1 -f base.sql -f ../migrations/20261223000000_erp_arriendos.sql -f test.sql
