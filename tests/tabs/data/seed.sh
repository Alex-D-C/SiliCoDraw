#!/bin/sh
# Puts the made-up fixture into this run's figures folder as data/made-up-demo.csv (run before the checks' runner).
# N = the run's folder (it holds tree/, the program files); default: two levels above tree/.
H=$(cd "$(dirname "$0")" && pwd)
N=${N:-$(cd "$H/../../../../.." && pwd)}
mkdir -p "$N/workspace/data/data"
cp "$H/fixture-made-up.csv" "$N/workspace/data/data/made-up-demo.csv"
cp "$H/fixture-wide-made-up.csv" "$N/workspace/data/data/made-up-wide.csv"
