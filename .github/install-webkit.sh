#!/bin/bash
# Installs WebKit and the system packages it needs. It normally takes half a minute, but now and then a download hangs until
# the job runs out of time: each step is stopped after three minutes and tried again, three times at most.
again() {
  for n in 1 2 3; do
    "$@" && return 0
    echo "::warning::Try $n of 3 failed or took too long: $*"
    sudo dpkg --configure -a || true # a package that was stopped halfway
  done
  return 1
}
# As root from the start, so the time limit can stop apt too.
again sudo env "PATH=$PATH" timeout -k 10 180 npx playwright install-deps webkit || exit 1
again timeout -k 10 180 npx playwright install webkit
