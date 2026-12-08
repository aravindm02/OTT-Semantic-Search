#!/usr/bin/env bash
# No-sudo, no-Docker local stack for the POC. Everything lives under $RT (outside the repo).
#   scripts/local-stack.sh install   download official builds (Ollama, Elasticsearch 8, Kafka)
#   scripts/local-stack.sh start     start all three in the background
#   scripts/local-stack.sh stop      stop them
#   scripts/local-stack.sh status    show what is up
# MongoDB is not managed here: the POC uses the MongoDB already running on localhost:27017.
set -euo pipefail

RT="${OTT_POC_RUNTIME:-$HOME/.local/share/ott-poc-runtime}"
ES_VERSION=8.15.3
KAFKA_VERSION=3.8.0
KAFKA_DIR="kafka_2.13-$KAFKA_VERSION"
ES_DIR="elasticsearch-$ES_VERSION"

ES_HEAP="${ES_HEAP:-512m}"
KAFKA_HEAP="${KAFKA_HEAP:-256m}"

mkdir -p "$RT/downloads" "$RT/logs" "$RT/run"

fetch() { # url dest
	[ -s "$2" ] && { echo "  have $(basename "$2")"; return; }
	echo "  downloading $(basename "$2")"
	curl -fL --retry 3 -o "$2.part" "$1" && mv "$2.part" "$2"
}

verify_sha512() { # file sha512-url
	local expected
	expected=$(curl -fsSL "$2" | awk '{print $1}')
	echo "$expected  $1" | sha512sum -c --quiet - && echo "  sha512 ok $(basename "$1")"
}

install() {
	echo "runtime dir: $RT"
	if [ ! -x "$RT/ollama/bin/ollama" ]; then
		fetch https://ollama.com/download/ollama-linux-amd64.tar.zst "$RT/downloads/ollama.tar.zst"
		mkdir -p "$RT/ollama"
		tar --use-compress-program=unzstd -xf "$RT/downloads/ollama.tar.zst" -C "$RT/ollama"
	fi
	if [ ! -d "$RT/$ES_DIR" ]; then
		local es_tgz="$RT/downloads/$ES_DIR-linux-x86_64.tar.gz"
		fetch "https://artifacts.elastic.co/downloads/elasticsearch/$ES_DIR-linux-x86_64.tar.gz" "$es_tgz"
		verify_sha512 "$es_tgz" "https://artifacts.elastic.co/downloads/elasticsearch/$ES_DIR-linux-x86_64.tar.gz.sha512"
		tar -xzf "$es_tgz" -C "$RT"
	fi
	if [ ! -d "$RT/$KAFKA_DIR" ]; then
		local k_tgz="$RT/downloads/$KAFKA_DIR.tgz"
		fetch "https://archive.apache.org/dist/kafka/$KAFKA_VERSION/$KAFKA_DIR.tgz" "$k_tgz"
		verify_sha512 "$k_tgz" "https://archive.apache.org/dist/kafka/$KAFKA_VERSION/$KAFKA_DIR.tgz.sha512" || {
			# Apache publishes this file in gpg-style multi-line format; compare normalised hex instead.
			local want got
			want=$(curl -fsSL "https://archive.apache.org/dist/kafka/$KAFKA_VERSION/$KAFKA_DIR.tgz.sha512" | cut -d: -f2 | tr -d ' \n' | tr 'A-F' 'a-f')
			got=$(sha512sum "$k_tgz" | awk '{print $1}')
			[ "$want" = "$got" ] && echo "  sha512 ok $(basename "$k_tgz")" || { echo "  sha512 MISMATCH"; exit 1; }
		}
		tar -xzf "$k_tgz" -C "$RT"
	fi
	echo "installed. Disk used: $(du -sh "$RT" | cut -f1)"
}

up() { curl -s -m 2 -o /dev/null "$1"; }

start() {
	# Ollama
	if up http://127.0.0.1:11434/api/tags; then echo "ollama already up"; else
		OLLAMA_HOST=127.0.0.1:11434 OLLAMA_MODELS="$RT/ollama-models" OLLAMA_KEEP_ALIVE=10m \
			nohup "$RT/ollama/bin/ollama" serve >"$RT/logs/ollama.log" 2>&1 &
		echo $! >"$RT/run/ollama.pid"
		echo "ollama starting (log: $RT/logs/ollama.log)"
	fi

	# Elasticsearch (loopback bind = dev mode, so no vm.max_map_count/sudo needed)
	if up http://127.0.0.1:9200; then echo "elasticsearch already up"; else
		ES_JAVA_OPTS="-Xms$ES_HEAP -Xmx$ES_HEAP" "$RT/$ES_DIR/bin/elasticsearch" -d -p "$RT/run/es.pid" \
			-Ediscovery.type=single-node -Enetwork.host=127.0.0.1 -Ehttp.port=9200 \
			-Expack.security.enabled=false -Expack.ml.enabled=false \
			-Eingest.geoip.downloader.enabled=false \
			-Ecluster.routing.allocation.disk.watermark.low=3gb \
			-Ecluster.routing.allocation.disk.watermark.high=2gb \
			-Ecluster.routing.allocation.disk.watermark.flood_stage=1gb \
			-Epath.data="$RT/es-data" -Epath.logs="$RT/logs/es" >"$RT/logs/es-start.log" 2>&1
		echo "elasticsearch starting (heap $ES_HEAP, log: $RT/logs/es)"
	fi

	# Kafka (KRaft, single node), using the JDK bundled with Elasticsearch
	if (exec 3<>/dev/tcp/127.0.0.1/9092) 2>/dev/null; then echo "kafka already up"; else
		local cfg="$RT/run/kafka-server.properties"
		sed "s#^log.dirs=.*#log.dirs=$RT/kafka-data#" "$RT/$KAFKA_DIR/config/kraft/server.properties" >"$cfg"
		export JAVA_HOME="$RT/$ES_DIR/jdk" KAFKA_HEAP_OPTS="-Xms$KAFKA_HEAP -Xmx$KAFKA_HEAP" LOG_DIR="$RT/logs/kafka"
		if [ ! -f "$RT/kafka-data/meta.properties" ]; then
			"$RT/$KAFKA_DIR/bin/kafka-storage.sh" format -t "$("$RT/$KAFKA_DIR/bin/kafka-storage.sh" random-uuid)" -c "$cfg" >/dev/null
		fi
		"$RT/$KAFKA_DIR/bin/kafka-server-start.sh" -daemon "$cfg"
		echo "kafka starting (heap $KAFKA_HEAP, log: $RT/logs/kafka)"
	fi

	# Warm the embedding model so the first search does not pay the cold model load (~20-40 s on CPU).
	local model="${EMBEDDING_MODEL:-$(grep -s '^EMBEDDING_MODEL=' .env | cut -d= -f2)}"
	model="${model:-bge-m3}"
	timeout 60 bash -c 'until curl -s -o /dev/null http://127.0.0.1:11434/api/tags; do :; done' || true
	echo "warming $model ..."
	curl -s -m 120 -o /dev/null http://127.0.0.1:11434/api/embed -d "{\"model\":\"$model\",\"input\":\"warm up\",\"keep_alive\":\"30m\"}" \
		&& echo "$model loaded" || echo "warm-up skipped (model not pulled yet? npm run stack:pull-model)"
}

stop() {
	[ -f "$RT/run/ollama.pid" ] && kill "$(cat "$RT/run/ollama.pid")" 2>/dev/null && echo "ollama stopped" || true
	rm -f "$RT/run/ollama.pid"
	[ -f "$RT/run/es.pid" ] && kill "$(cat "$RT/run/es.pid")" 2>/dev/null && echo "elasticsearch stopped" || true
	if [ -d "$RT/$KAFKA_DIR" ]; then
		JAVA_HOME="$RT/$ES_DIR/jdk" "$RT/$KAFKA_DIR/bin/kafka-server-stop.sh" >/dev/null 2>&1 && echo "kafka stopped" || true
	fi
}

status() {
	up http://127.0.0.1:11434/api/tags && echo "ollama        UP   $(curl -s 127.0.0.1:11434/api/version)" || echo "ollama        down"
	up http://127.0.0.1:9200 && echo "elasticsearch UP   $(curl -s 127.0.0.1:9200 | grep -o '"number" : "[^"]*"')" || echo "elasticsearch down"
	(exec 3<>/dev/tcp/127.0.0.1/9092) 2>/dev/null && echo "kafka         UP   :9092" || echo "kafka         down"
	(exec 3<>/dev/tcp/127.0.0.1/27017) 2>/dev/null && echo "mongodb       UP   :27017 (local install)" || echo "mongodb       down"
}

case "${1:-status}" in
	install) install ;;
	start) start ;;
	stop) stop ;;
	status) status ;;
	*) echo "usage: $0 install|start|stop|status"; exit 1 ;;
esac
