// YBM과 공개 Java 모의고사의 유형을 참고한 자체 제작 문제입니다.
export const COS_PRO_SETS = [
  {
    title: '모의 1회',
    problems: [
      {
        title: "중복 결제 알림",
        type: "빈칸 채우기",
        topic: "해시",
        prompt: "승인 번호 목록 ids를 왼쪽부터 확인합니다. 두 번째로 등장하는 순간마다 그 번호를 결과에 추가하세요. 세 번째 이후 등장은 건너뜁니다.",
        limits: "ids의 길이 0~200,000. 번호는 1~10⁹.",
        parameters: ["int[]"],
        returns: "int[]",
        samples: [[[[4,7,4,4,7,3]],[4,7]],[[[1,2]],[]]],
        starter: `import java.util.*;

class Solution {
    public int[] solution(int[] ids) {
        Map<Integer, Integer> counts = new HashMap<>();
        List<Integer> result = new ArrayList<>();
        for (int id : ids) {
            int count = counts.getOrDefault(id, 0) + 1;
            counts.put(id, count);
            if (____) {
                result.add(id);
            }
        }
        int[] answer = new int[result.size()];
        for (int i = 0; i < result.size(); i++) {
            answer[i] = result.get(i);
        }
        return answer;
    }
}`,
        solution: `import java.util.*;

class Solution {
    public int[] solution(int[] ids) {
        Map<Integer, Integer> counts = new HashMap<>();
        List<Integer> result = new ArrayList<>();
        for (int id : ids) {
            int count = counts.getOrDefault(id, 0) + 1;
            counts.put(id, count);
            if (count == 2) {
                result.add(id);
            }
        }
        int[] answer = new int[result.size()];
        for (int i = 0; i < result.size(); i++) {
            answer[i] = result.get(i);
        }
        return answer;
    }
}`,
        explanation: "현재 빈도가 정확히 2일 때만 추가하면 중복 알림은 번호당 한 번만 생성됩니다. 평균 시간 O(n), 공간 O(n).",
      },
      {
        title: "이체 한도에 가장 가까운 두 건",
        type: "한 줄 수정",
        topic: "정렬, 투 포인터",
        prompt: "서로 다른 두 인덱스의 이체 금액을 합산하세요. limit 이하인 합 중 최댓값을 반환하고, 가능한 조합이 없으면 -1을 반환하세요. 잘못된 한 줄을 고치세요.",
        limits: "amounts의 길이 2~200,000. 금액과 limit은 1~10⁹.",
        parameters: ["int[]","int"],
        returns: "int",
        samples: [[[[2,8,4,5],10],10],[[[4,5,99],9],9],[[[6,7],10],-1]],
        starter: `import java.util.*;

class Solution {
    public int solution(int[] amounts, int limit) {
        int[] values = amounts.clone();
        Arrays.sort(values);
        int left = 0;
        int right = values.length - 1;
        int best = -1;
        while (left < right) {
            int total = values[left] + values[right];
            if (total > limit) {
                left++;
            } else {
                best = Math.max(best, total);
                left++;
            }
        }
        return best;
    }
}`,
        solution: `import java.util.*;

class Solution {
    public int solution(int[] amounts, int limit) {
        int[] values = amounts.clone();
        Arrays.sort(values);
        int left = 0;
        int right = values.length - 1;
        int best = -1;
        while (left < right) {
            int total = values[left] + values[right];
            if (total > limit) {
                right--;
            } else {
                best = Math.max(best, total);
                left++;
            }
        }
        return best;
    }
}`,
        explanation: "한도를 넘었을 때는 큰 쪽을 줄여야 합이 작아집니다. 유효한 합을 기록한 뒤 작은 쪽을 키웁니다. 시간 O(n log n), 공간 O(n).",
      },
      {
        title: "정산 잔액이 같은 구간",
        type: "완성형",
        topic: "누적합, 해시",
        prompt: "일별 순변동 금액 changes에서 합계가 target인 비어 있지 않은 연속 구간의 개수를 반환하세요.",
        limits: "changes의 길이 0~200,000. 원소와 target의 절댓값은 10⁹ 이하.",
        parameters: ["int[]","int"],
        returns: "long",
        samples: [[[[2,-2,2,-2],0],4],[[[0,0],0],3]],
        starter: `import java.util.*;

class Solution {
    public long solution(int[] changes, int target) {
        // 여기에 풀이를 작성하세요.
        throw new UnsupportedOperationException("미작성");
    }
}`,
        solution: `import java.util.*;

class Solution {
    public long solution(int[] changes, int target) {
        Map<Long, Integer> counts = new HashMap<>();
        counts.put(0L, 1);
        long prefix = 0;
        long answer = 0;
        for (int change : changes) {
            prefix += change;
            answer += counts.getOrDefault(prefix - target, 0);
            counts.put(prefix, counts.getOrDefault(prefix, 0) + 1);
        }
        return answer;
    }
}`,
        explanation: "현재 누적합이 p일 때 앞에서 p-target이 등장한 횟수가 현재 위치에서 끝나는 구간 수입니다. 누적합 0을 미리 넣어 첫 원소부터 시작하는 구간도 셉니다. 평균 시간 O(n), 공간 O(n).",
      },
      {
        title: "점검 시간 합치기",
        type: "빈칸 채우기",
        topic: "구간 병합",
        prompt: "정렬되지 않은 점검 시간 [시작, 종료) 목록을 합치세요. 겹치거나 끝과 시작이 같으면 한 구간으로 통합합니다. 결과를 시작 시간 오름차순으로 반환하세요.",
        limits: "intervals의 길이 0~100,000. 0 ≤ 시작 < 종료 ≤ 10⁹.",
        parameters: ["int[][]"],
        returns: "int[][]",
        samples: [[[[[8,10],[1,3],[3,6],[2,4]]],[[1,6],[8,10]]],[[[]],[]]],
        starter: `import java.util.*;

class Solution {
    public int[][] solution(int[][] intervals) {
        int[][] sorted = intervals.clone();
        Arrays.sort(sorted, new Comparator<int[]>() {
            public int compare(int[] first, int[] second) {
                return Integer.compare(first[0], second[0]);
            }
        });
        List<int[]> merged = new ArrayList<>();
        for (int[] range : sorted) {
            int[] last = merged.isEmpty() ? null : merged.get(merged.size() - 1);
            if (____) {
                last[1] = Math.max(last[1], range[1]);
            } else {
                merged.add(range.clone());
            }
        }
        return merged.toArray(new int[0][]);
    }
}`,
        solution: `import java.util.*;

class Solution {
    public int[][] solution(int[][] intervals) {
        int[][] sorted = intervals.clone();
        Arrays.sort(sorted, new Comparator<int[]>() {
            public int compare(int[] first, int[] second) {
                return Integer.compare(first[0], second[0]);
            }
        });
        List<int[]> merged = new ArrayList<>();
        for (int[] range : sorted) {
            int[] last = merged.isEmpty() ? null : merged.get(merged.size() - 1);
            if (last != null && range[0] <= last[1]) {
                last[1] = Math.max(last[1], range[1]);
            } else {
                merged.add(range.clone());
            }
        }
        return merged.toArray(new int[0][]);
    }
}`,
        explanation: "시작점 순으로 보면 마지막 구간만 확인하면 됩니다. 병합할 때 긴 종료점을 보존해야 포함 관계도 처리됩니다. 시간 O(n log n), 공간 O(n).",
      },
      {
        title: "비밀 코드 조각 찾기",
        type: "한 줄 수정",
        topic: "슬라이딩 윈도우",
        prompt: "소문자 문자열 text에서 서로 다른 문자를 k개 이하로 포함하는 가장 긴 연속 조각의 길이를 반환하세요. 잘못된 한 줄을 고치세요.",
        limits: "text의 길이 0~200,000. 1 ≤ k ≤ 26.",
        parameters: ["String","int"],
        returns: "int",
        samples: [[["abaccc",2],4],[["aabb",1],2]],
        starter: `import java.util.*;

class Solution {
    public int solution(String text, int k) {
        int[] counts = new int[26];
        int distinct = 0;
        int left = 0;
        int best = 0;
        for (int right = 0; right < text.length(); right++) {
            if (counts[text.charAt(right) - 'a']++ == 0) {
                distinct++;
            }
            while (distinct > k) {
                if (--counts[text.charAt(left++) - 'a'] == 0) {
                    distinct--;
                }
            }
            best = Math.max(best, right - left);
        }
        return best;
    }
}`,
        solution: `import java.util.*;

class Solution {
    public int solution(String text, int k) {
        int[] counts = new int[26];
        int distinct = 0;
        int left = 0;
        int best = 0;
        for (int right = 0; right < text.length(); right++) {
            if (counts[text.charAt(right) - 'a']++ == 0) {
                distinct++;
            }
            while (distinct > k) {
                if (--counts[text.charAt(left++) - 'a'] == 0) {
                    distinct--;
                }
            }
            best = Math.max(best, right - left + 1);
        }
        return best;
    }
}`,
        explanation: "문자의 빈도가 0으로 바뀔 때 distinct를 줄입니다. 윈도우 양 끝을 포함하므로 길이는 right-left+1입니다. 시간 O(n), 공간 O(1).",
      },
      {
        title: "대시보드 최소 작업 슬롯",
        type: "빈칸 채우기",
        topic: "이분 탐색",
        prompt: "순서가 고정된 작업의 소요 시간 durations을 최대 slots개의 연속 묶음으로 나눕니다. 가장 오래 걸리는 묶음의 소요 시간 합을 최소화해 반환하세요.",
        limits: "작업 1~100,000개. 시간 1~10⁶. 1 ≤ slots ≤ 작업 수.",
        parameters: ["int[]","int"],
        returns: "long",
        samples: [[[[7,2,5,10,8],2],18],[[[3,9,1],3],9]],
        starter: `import java.util.*;

class Solution {
    public long solution(int[] durations, int slots) {
        long low = 0;
        long high = 0;
        for (int duration : durations) {
            low = Math.max(low, duration);
            high += duration;
        }
        while (low < high) {
            long limit = low + (high - low) / 2;
            int groups = 1;
            long used = 0;
            for (int duration : durations) {
                if (used + duration > limit) {
                    groups++;
                    used = 0;
                }
                used += duration;
            }
            if (____) {
                high = limit;
            } else {
                low = limit + 1;
            }
        }
        return low;
    }
}`,
        solution: `import java.util.*;

class Solution {
    public long solution(int[] durations, int slots) {
        long low = 0;
        long high = 0;
        for (int duration : durations) {
            low = Math.max(low, duration);
            high += duration;
        }
        while (low < high) {
            long limit = low + (high - low) / 2;
            int groups = 1;
            long used = 0;
            for (int duration : durations) {
                if (used + duration > limit) {
                    groups++;
                    used = 0;
                }
                used += duration;
            }
            if (groups <= slots) {
                high = limit;
            } else {
                low = limit + 1;
            }
        }
        return low;
    }
}`,
        explanation: "주어진 상한에 대해 앞에서부터 가능한 만큼 담으면 필요한 묶음 수가 최소입니다. 가능한 첫 상한을 이분 탐색합니다. 시간 O(n log(sum(durations))), 추가 공간 O(1).",
      },
      {
        title: "영업점 장애 알림 전파",
        type: "완성형",
        topic: "멀티 소스 BFS",
        prompt: "영업점 번호는 0부터 n-1입니다. 양방향 연결 edges를 한 번 건너는 데 1분이 걸립니다. sources에서 동시에 알림을 보내고 각 지점의 최초 도달 시간을 반환하세요. 도달할 수 없으면 -1입니다.",
        limits: "n은 1~100,000. 연결은 0~200,000개. sources는 비어 있지 않으며 중복되지 않습니다.",
        parameters: ["int","int[][]","int[]"],
        returns: "int[]",
        samples: [[[6,[[0,1],[1,2],[2,3],[3,4]],[0,4]],[0,1,2,1,0,-1]],[[1,[],[0]],[0]]],
        starter: `import java.util.*;

class Solution {
    public int[] solution(int n, int[][] edges, int[] sources) {
        // 여기에 풀이를 작성하세요.
        throw new UnsupportedOperationException("미작성");
    }
}`,
        solution: `import java.util.*;

class Solution {
    public int[] solution(int n, int[][] edges, int[] sources) {
        List<List<Integer>> graph = new ArrayList<>();
        for (int i = 0; i < n; i++) {
            graph.add(new ArrayList<>());
        }
        for (int[] edge : edges) {
            graph.get(edge[0]).add(edge[1]);
            graph.get(edge[1]).add(edge[0]);
        }
        int[] distance = new int[n];
        Arrays.fill(distance, -1);
        Deque<Integer> queue = new ArrayDeque<>();
        for (int source : sources) {
            distance[source] = 0;
            queue.addLast(source);
        }
        while (!queue.isEmpty()) {
            int node = queue.removeFirst();
            for (int neighbor : graph.get(node)) {
                if (distance[neighbor] == -1) {
                    distance[neighbor] = distance[node] + 1;
                    queue.addLast(neighbor);
                }
            }
        }
        return distance;
    }
}`,
        explanation: "모든 시작점을 거리 0으로 넣고 한 번의 BFS를 수행합니다. 처음 방문이 가장 가까운 시작점에서의 거리입니다. 시간과 공간 O(n+m).",
      },
      {
        title: "응답 시간 상위 요청 유지",
        type: "빈칸 채우기",
        topic: "최소 힙",
        prompt: "응답 시간 streams를 하나씩 받은 뒤, 지금까지의 k번째로 큰 값을 결과 목록에 추가하세요. 값이 k개 미만일 때는 -1입니다. 같은 값도 개별 요청으로 셉니다.",
        limits: "streams의 길이 0~200,000. 1 ≤ k ≤ 200,000. 응답 시간 0~10⁹.",
        parameters: ["int[]","int"],
        returns: "int[]",
        samples: [[[[8,2,9,8,10],3],[-1,-1,2,8,8]],[[[9,1],1],[9,9]]],
        starter: `import java.util.*;

class Solution {
    public int[] solution(int[] streams, int k) {
        PriorityQueue<Integer> heap = new PriorityQueue<>();
        int[] answer = new int[streams.length];
        for (int i = 0; i < streams.length; i++) {
            int value = streams[i];
            if (heap.size() < k) {
                heap.add(value);
            } else if (____) {
                heap.remove();
                heap.add(value);
            }
            answer[i] = heap.size() == k ? heap.element() : -1;
        }
        return answer;
    }
}`,
        solution: `import java.util.*;

class Solution {
    public int[] solution(int[] streams, int k) {
        PriorityQueue<Integer> heap = new PriorityQueue<>();
        int[] answer = new int[streams.length];
        for (int i = 0; i < streams.length; i++) {
            int value = streams[i];
            if (heap.size() < k) {
                heap.add(value);
            } else if (value > heap.element()) {
                heap.remove();
                heap.add(value);
            }
            answer[i] = heap.size() == k ? heap.element() : -1;
        }
        return answer;
    }
}`,
        explanation: "힙에 현재까지의 상위 k개만 남깁니다. 힙의 최소값이 전체에서 k번째 큰 값입니다. 시간 O(n log(k+1)), 결과 제외 공간 O(k).",
      },
      {
        title: "서로 붙지 않는 점검 선택",
        type: "한 줄 수정",
        topic: "동적 계획법",
        prompt: "가지런히 놓인 설비의 점검 점수 scores가 주어집니다. 인접한 두 설비를 동시에 선택할 수 없을 때 최대 점수 합을 반환하세요. 아무것도 고르지 않아도 됩니다. 잘못된 한 줄을 고치세요.",
        limits: "scores의 길이 0~200,000. 점수의 절댓값 10⁹ 이하.",
        parameters: ["int[]"],
        returns: "long",
        samples: [[[[4,9,7,10]],19],[[[-3,-2]],0]],
        starter: `import java.util.*;

class Solution {
    public long solution(int[] scores) {
        long before = 0;
        long best = 0;
        for (int score : scores) {
            long next = Math.max(best, best + score);
            before = best;
            best = next;
        }
        return best;
    }
}`,
        solution: `import java.util.*;

class Solution {
    public long solution(int[] scores) {
        long before = 0;
        long best = 0;
        for (int score : scores) {
            long next = Math.max(best, before + score);
            before = best;
            best = next;
        }
        return best;
    }
}`,
        explanation: "현재 설비를 고르면 두 칸 전까지의 최적값에 점수를 더해야 합니다. 이전 값과 이번 값을 덮어쓰기 전에 next를 먼저 계산합니다. 시간 O(n), 추가 공간 O(1).",
      },
      {
        title: "창구 신청과 취소 처리",
        type: "완성형",
        topic: "상태 시뮬레이션",
        prompt: "상품별 신청 가능 수량 stock과 순서대로 처리할 requests가 주어집니다. 요청 [상품 번호, 수량]에서 양수는 신청, 음수는 취소(수량 반환)입니다. 신청은 수량이 충분할 때만 전부 처리하고, 취소는 항상 처리합니다. 각 요청의 처리 결과를 성공 1, 실패 0으로 반환하세요. 실패한 신청은 수량을 바꾸지 않습니다.",
        limits: "상품과 요청은 각각 최대 100,000개. 상품 번호는 0부터 시작합니다. 초기 수량은 0~10,000, 요청 수량의 절댓값은 1~10,000입니다.",
        parameters: ["int[]","int[][]"],
        returns: "int[]",
        samples: [[[[3,1],[[0,4],[0,3],[1,1],[0,-2],[0,2]]],[0,1,1,1,1]],[[[0],[[0,-1],[0,1],[0,1]]],[1,1,0]],[[[2],[]],[]]],
        starter: `import java.util.*;

class Solution {
    public int[] solution(int[] stock, int[][] requests) {
        // 여기에 풀이를 작성하세요.
        throw new UnsupportedOperationException("미작성");
    }
}`,
        solution: `import java.util.*;

class Solution {
    public int[] solution(int[] stock, int[][] requests) {
        int[] remaining = stock.clone();
        int[] accepted = new int[requests.length];
        for (int i = 0; i < requests.length; i++) {
            int item = requests[i][0];
            int units = requests[i][1];
            if (units > 0 && remaining[item] >= units) {
                remaining[item] -= units;
                accepted[i] = 1;
            } else if (units < 0) {
                remaining[item] -= units;
                accepted[i] = 1;
            }
        }
        return accepted;
    }
}`,
        explanation: "요청을 순서대로 처리하며 상품별 잔여 수량을 유지합니다. 실패한 신청에서 수량을 빼면 이후 신청 결과까지 달라집니다. 상품 수를 n, 요청 수를 q라고 할 때 시간 O(n+q), 결과 제외 공간 O(n).",
      },
    ],
  },
  {
    title: '모의 2회',
    problems: [
      {
        title: "배치 승인 순서",
        type: "빈칸 채우기",
        topic: "위상 정렬, 힙",
        prompt: "작업은 0부터 n-1까지이고, edges의 각 [a,b]는 a를 끝낸 뒤 b를 해야 한다는 뜻입니다. 매번 지금 가능한 작업 중 가장 작은 번호를 선택하세요. 모든 작업을 끝낼 수 없으면 빈 목록을 반환하세요.",
        limits: "작업 1~100,000개. 의존 관계 0~200,000개.",
        parameters: ["int","int[][]"],
        returns: "int[]",
        samples: [[[4,[[0,2],[1,2],[1,3]]],[0,1,2,3]],[[2,[[0,1],[1,0]]],[]]],
        starter: `import java.util.*;

class Solution {
    public int[] solution(int n, int[][] edges) {
        List<List<Integer>> outgoing = new ArrayList<>();
        for (int i = 0; i < n; i++) {
            outgoing.add(new ArrayList<>());
        }
        int[] indegree = new int[n];
        for (int[] edge : edges) {
            outgoing.get(edge[0]).add(edge[1]);
            indegree[edge[1]]++;
        }
        PriorityQueue<Integer> ready = new PriorityQueue<>();
        for (int i = 0; i < n; i++) {
            if (indegree[i] == 0) {
                ready.add(i);
            }
        }
        int[] order = new int[n];
        int size = 0;
        while (!ready.isEmpty()) {
            int task = ready.remove();
            order[size++] = task;
            for (int next : outgoing.get(task)) {
                if (____) {
                    ready.add(next);
                }
            }
        }
        return size == n ? order : new int[0];
    }
}`,
        solution: `import java.util.*;

class Solution {
    public int[] solution(int n, int[][] edges) {
        List<List<Integer>> outgoing = new ArrayList<>();
        for (int i = 0; i < n; i++) {
            outgoing.add(new ArrayList<>());
        }
        int[] indegree = new int[n];
        for (int[] edge : edges) {
            outgoing.get(edge[0]).add(edge[1]);
            indegree[edge[1]]++;
        }
        PriorityQueue<Integer> ready = new PriorityQueue<>();
        for (int i = 0; i < n; i++) {
            if (indegree[i] == 0) {
                ready.add(i);
            }
        }
        int[] order = new int[n];
        int size = 0;
        while (!ready.isEmpty()) {
            int task = ready.remove();
            order[size++] = task;
            for (int next : outgoing.get(task)) {
                if (--indegree[next] == 0) {
                    ready.add(next);
                }
            }
        }
        return size == n ? order : new int[0];
    }
}`,
        explanation: "진입 차수가 0이 되는 순간 선행 작업이 모두 끝납니다. 준비된 작업을 최소 힙으로 관리합니다. 시간 O(m+n log(n+1)), 공간 O(n+m).",
      },
      {
        title: "출금 기록에서 목표액 이상인 구간",
        type: "한 줄 수정",
        topic: "슬라이딩 윈도우",
        prompt: "양수 금액 목록 amounts에서 합이 target 이상인 가장 짧은 연속 구간의 길이를 반환하세요. 가능한 구간이 없으면 0을 반환하세요. 잘못된 한 줄을 고치세요.",
        limits: "금액은 1~10⁹, 목록 길이는 0~200,000. target은 1 이상.",
        parameters: ["int[]","long"],
        returns: "int",
        samples: [[[[2,3,1,2,4,3],7],2],[[[1,1],3],0],[[[7],7],1]],
        starter: `import java.util.*;

class Solution {
    public int solution(int[] amounts, long target) {
        long total = 0;
        int left = 0;
        int best = amounts.length + 1;
        for (int right = 0; right < amounts.length; right++) {
            total += amounts[right];
            while (total > target) {
                best = Math.min(best, right - left + 1);
                total -= amounts[left++];
            }
        }
        return best <= amounts.length ? best : 0;
    }
}`,
        solution: `import java.util.*;

class Solution {
    public int solution(int[] amounts, long target) {
        long total = 0;
        int left = 0;
        int best = amounts.length + 1;
        for (int right = 0; right < amounts.length; right++) {
            total += amounts[right];
            while (total >= target) {
                best = Math.min(best, right - left + 1);
                total -= amounts[left++];
            }
        }
        return best <= amounts.length ? best : 0;
    }
}`,
        explanation: "목표를 만족하는 동안 왼쪽을 계속 좁히면 같은 오른쪽 끝에서 가장 짧은 구간을 찾습니다. 합이 목표와 같을 때도 검사합니다. 시간 O(n), 추가 공간 O(1).",
      },
      {
        title: "상담 창구 동시 사용량",
        type: "완성형",
        topic: "이벤트 정렬",
        prompt: "각 상담은 [start,end) 동안 창구 하나를 사용합니다. 동시에 사용 중인 창구 수의 최댓값을 반환하세요. 한 상담이 끝난 시간에 다른 상담이 시작하면 같은 창구를 사용할 수 있습니다.",
        limits: "intervals의 길이 0~200,000. 0 ≤ start < end ≤ 10⁹.",
        parameters: ["int[][]"],
        returns: "int",
        samples: [[[[[1,4],[2,4],[4,7],[4,5]]],2],[[[[0,3],[1,2],[1,3]]],3],[[[]],0]],
        starter: `import java.util.*;

class Solution {
    public int solution(int[][] intervals) {
        // 여기에 풀이를 작성하세요.
        throw new UnsupportedOperationException("미작성");
    }
}`,
        solution: `import java.util.*;

class Solution {
    public int solution(int[][] intervals) {
        int[][] events = new int[intervals.length * 2][2];
        for (int i = 0; i < intervals.length; i++) {
            events[i * 2] = new int[]{intervals[i][0], 1};
            events[i * 2 + 1] = new int[]{intervals[i][1], -1};
        }
        Arrays.sort(events, new Comparator<int[]>() {
            public int compare(int[] first, int[] second) {
                int byTime = Integer.compare(first[0], second[0]);
                return byTime == 0 ? Integer.compare(first[1], second[1]) : byTime;
            }
        });
        int active = 0;
        int best = 0;
        for (int[] event : events) {
            active += event[1];
            best = Math.max(best, active);
        }
        return best;
    }
}`,
        explanation: "시간이 같으면 -1이 +1보다 먼저 정렬되므로 종료를 먼저 반영합니다. 구간의 끝을 제외한다는 조건과 일치합니다. 시간 O(n log n), 공간 O(n).",
      },
      {
        title: "사용 한도 초과 시점 찾기",
        type: "빈칸 채우기",
        topic: "누적합, 경계 탐색",
        prompt: "음이 아닌 사용량 amounts를 첫날부터 누적합니다. 각 기준값 limits[i]에 대해 누적량이 처음으로 해당 값을 초과한 날을 1부터 세어 반환합니다. 끝까지 초과하지 않으면 -1입니다.",
        limits: "두 목록의 길이 0~200,000. 사용량과 기준값은 0~10⁹.",
        parameters: ["int[]","int[]"],
        returns: "int[]",
        samples: [[[[2,0,3,5],[0,2,4,10]],[1,3,3,-1]],[[[0,0],[0]],[-1]]],
        starter: `import java.util.*;

class Solution {
    public int[] solution(int[] amounts, int[] limits) {
        long[] prefix = new long[amounts.length];
        long sum = 0;
        for (int i = 0; i < amounts.length; i++) {
            sum += amounts[i];
            prefix[i] = sum;
        }
        int[] answer = new int[limits.length];
        for (int i = 0; i < limits.length; i++) {
            int left = 0;
            int right = prefix.length;
            while (left < right) {
                int mid = left + (right - left) / 2;
                if (____) {
                    left = mid + 1;
                } else {
                    right = mid;
                }
            }
            answer[i] = left == prefix.length ? -1 : left + 1;
        }
        return answer;
    }
}`,
        solution: `import java.util.*;

class Solution {
    public int[] solution(int[] amounts, int[] limits) {
        long[] prefix = new long[amounts.length];
        long sum = 0;
        for (int i = 0; i < amounts.length; i++) {
            sum += amounts[i];
            prefix[i] = sum;
        }
        int[] answer = new int[limits.length];
        for (int i = 0; i < limits.length; i++) {
            int left = 0;
            int right = prefix.length;
            while (left < right) {
                int mid = left + (right - left) / 2;
                if (prefix[mid] <= limits[i]) {
                    left = mid + 1;
                } else {
                    right = mid;
                }
            }
            answer[i] = left == prefix.length ? -1 : left + 1;
        }
        return answer;
    }
}`,
        explanation: "누적 사용량은 감소하지 않습니다. 이분 탐색에서 누적량이 기준값 이하이면 왼쪽 경계를 옮겨 같은 값까지 건너뜁니다. 시간 O(n+q log(n+1)), 결과 제외 공간 O(n).",
      },
      {
        title: "보고서 승인 묶음",
        type: "한 줄 수정",
        topic: "스택",
        prompt: "문자열의 괄호 (), [], {}가 모두 올바르게 닫히고 중첩되면 True를 반환하세요. 괄호가 아닌 문자는 무시합니다. 잘못된 한 줄을 고치세요.",
        limits: "text 길이 0~200,000. 괄호가 없는 문자열도 입력될 수 있습니다.",
        parameters: ["String"],
        returns: "boolean",
        samples: [[["[a{b}(c)]"],true],[["([)]"],false],[["(a"],false]],
        starter: `import java.util.*;

class Solution {
    public boolean solution(String text) {
        Map<Character, Character> pairs = Map.of(')', '(', ']', '[', '}', '{');
        Deque<Character> stack = new ArrayDeque<>();
        for (char ch : text.toCharArray()) {
            if (ch == '(' || ch == '[' || ch == '{') {
                stack.push(ch);
            } else if (pairs.containsKey(ch)) {
                if (stack.isEmpty() || !stack.pop().equals(pairs.get(ch))) {
                    return false;
                }
            }
        }
        return true;
    }
}`,
        solution: `import java.util.*;

class Solution {
    public boolean solution(String text) {
        Map<Character, Character> pairs = Map.of(')', '(', ']', '[', '}', '{');
        Deque<Character> stack = new ArrayDeque<>();
        for (char ch : text.toCharArray()) {
            if (ch == '(' || ch == '[' || ch == '{') {
                stack.push(ch);
            } else if (pairs.containsKey(ch)) {
                if (stack.isEmpty() || !stack.pop().equals(pairs.get(ch))) {
                    return false;
                }
            }
        }
        return stack.isEmpty();
    }
}`,
        explanation: "가장 최근의 열린 괄호부터 닫습니다. 순회가 끝난 뒤 스택이 비어 있어야 닫히지 않은 괄호가 없습니다. 시간 O(n), 공간 O(n).",
      },
      {
        title: "전산실 점검 로봇",
        type: "빈칸 채우기",
        topic: "격자 시뮬레이션",
        prompt: "0은 이동 가능한 칸, 1은 장애물인 board에서 로봇이 row, col을 시작점으로 북쪽을 보고 있습니다. L과 R은 제자리에서 각각 왼쪽과 오른쪽으로 90° 돌고 F는 한 칸 앞으로 갑니다. 벽이나 장애물에 막히면 그 자리에서 다음 명령을 수행합니다. [최종 행, 최종 열, 방문한 서로 다른 칸 수]를 반환하세요. 시작 칸도 방문으로 셉니다.",
        limits: "격자는 최대 300×300, 좌표는 0부터 시작하고 시작 칸은 이동할 수 있습니다. 명령은 L, R, F로만 이루어진 0~100,000자입니다.",
        parameters: ["int[][]","int","int","String"],
        returns: "int[]",
        samples: [[[[[0,0,0],[0,0,1],[0,0,0]],1,1,"RFRFLF"],[2,2,3]],[[[[0]],0,0,"LFF"],[0,0,1]],[[[[0,0]],0,1,"LFRRF"],[0,1,2]]],
        starter: `import java.util.*;

class Solution {
    public int[] solution(int[][] board, int row, int col, String commands) {
        int[] dr = {-1, 0, 1, 0};
        int[] dc = {0, 1, 0, -1};
        int direction = 0;
        int visited = 0;
        boolean[][] seen = new boolean[board.length][board[0].length];
        seen[row][col] = true;
        for (char command : commands.toCharArray()) {
            if (command == 'L') {
                direction = ____;
            } else if (command == 'R') {
                direction = (direction + 1) % 4;
            } else {
                int nr = row + dr[direction];
                int nc = col + dc[direction];
                if (nr < 0 || nr >= board.length || nc < 0 || nc >= board[0].length || board[nr][nc] == 1) {
                    continue;
                }
                row = nr;
                col = nc;
                if (!seen[row][col]) {
                    seen[row][col] = true;
                    visited++;
                }
            }
        }
        return new int[]{row, col, visited + 1};
    }
}`,
        solution: `import java.util.*;

class Solution {
    public int[] solution(int[][] board, int row, int col, String commands) {
        int[] dr = {-1, 0, 1, 0};
        int[] dc = {0, 1, 0, -1};
        int direction = 0;
        int visited = 0;
        boolean[][] seen = new boolean[board.length][board[0].length];
        seen[row][col] = true;
        for (char command : commands.toCharArray()) {
            if (command == 'L') {
                direction = (direction + 3) % 4;
            } else if (command == 'R') {
                direction = (direction + 1) % 4;
            } else {
                int nr = row + dr[direction];
                int nc = col + dc[direction];
                if (nr < 0 || nr >= board.length || nc < 0 || nc >= board[0].length || board[nr][nc] == 1) {
                    continue;
                }
                row = nr;
                col = nc;
                if (!seen[row][col]) {
                    seen[row][col] = true;
                    visited++;
                }
            }
        }
        return new int[]{row, col, visited + 1};
    }
}`,
        explanation: "북, 동, 남, 서 순서에서 왼쪽 회전은 인덱스를 하나 줄입니다. 음수 나머지를 피하려면 3을 더해 4로 나눕니다. 각 명령에서 방향, 위치, 방문 기록을 따로 갱신합니다. 시간 O(행×열+명령 수), 공간 O(행×열).",
      },
      {
        title: "모든 전산망 지점 연결하기",
        type: "완성형",
        topic: "유니온 파인드",
        prompt: "전산망의 지점은 0부터 n-1입니다. 양방향 연결 후보 links=[a,b,비용] 중 일부만 설치해 모든 지점을 서로 오갈 수 있게 하세요. 설치 비용의 최솟값을 반환하고, 전부 연결할 수 없으면 -1입니다.",
        limits: "지점 1~100,000개, 후보 0~200,000개, 비용 0~10⁹.",
        parameters: ["int","int[][]"],
        returns: "long",
        samples: [[[4,[[0,1,5],[1,2,1],[0,2,2],[2,3,4]]],7],[[3,[[0,1,1]]],-1],[[1,[]],0]],
        starter: `import java.util.*;

class Solution {
    public long solution(int n, int[][] links) {
        // 여기에 풀이를 작성하세요.
        throw new UnsupportedOperationException("미작성");
    }
}`,
        solution: `import java.util.*;

class Solution {
    public long solution(int n, int[][] links) {
        int[][] sorted = links.clone();
        Arrays.sort(sorted, new Comparator<int[]>() {
            public int compare(int[] first, int[] second) {
                return Integer.compare(first[2], second[2]);
            }
        });
        int[] parent = new int[n];
        int[] size = new int[n];
        for (int i = 0; i < n; i++) {
            parent[i] = i;
            size[i] = 1;
        }
        long cost = 0;
        int used = 0;
        for (int[] edge : sorted) {
            int a = find(parent, edge[0]);
            int b = find(parent, edge[1]);
            if (a == b) {
                continue;
            }
            if (size[a] < size[b]) {
                int swap = a;
                a = b;
                b = swap;
            }
            parent[b] = a;
            size[a] += size[b];
            cost += edge[2];
            if (++used == n - 1) {
                break;
            }
        }
        return used == n - 1 ? cost : -1;
    }

    private int find(int[] parent, int node) {
        while (node != parent[node]) {
            parent[node] = parent[parent[node]];
            node = parent[node];
        }
        return node;
    }
}`,
        explanation: "비용이 낮은 연결부터 확인해 서로 다른 집합에 속한 두 지점만 합칩니다. n-1개를 선택하면 모든 지점이 연결됩니다. 정렬이 지배적인 시간 O(n+m log(m+1)), 공간 O(n+m).",
      },
      {
        title: "장애가 몰린 사각 구역",
        type: "빈칸 채우기",
        topic: "2차원 누적합",
        prompt: "grid는 행과 열별 장애 수입니다. 각 [r1,c1,r2,c2] 요청에 대해 양 끝을 포함한 직사각형의 합을 반환하세요. 좌표는 0부터 시작합니다.",
        limits: "grid는 1×1~500×500. 요청 0~100,000개. 0 ≤ r1 ≤ r2, 0 ≤ c1 ≤ c2이고 모두 격자 안입니다. 장애 수는 0~10⁹이고 합계는 long으로 반환합니다.",
        parameters: ["int[][]","int[][]"],
        returns: "long[]",
        samples: [[[[[1,2,3],[4,5,6]],[[0,0,1,2],[1,1,1,2],[0,2,0,2]]],[21,11,3]],[[[[9]],[[0,0,0,0]]],[9]]],
        starter: `import java.util.*;

class Solution {
    public long[] solution(int[][] grid, int[][] queries) {
        int rows = grid.length;
        int cols = grid[0].length;
        long[][] prefix = new long[rows + 1][cols + 1];
        for (int r = 0; r < rows; r++) {
            for (int c = 0; c < cols; c++) {
                prefix[r + 1][c + 1] = grid[r][c] + prefix[r][c + 1] + prefix[r + 1][c] - prefix[r][c];
            }
        }
        long[] result = new long[queries.length];
        for (int i = 0; i < queries.length; i++) {
            int r1 = queries[i][0], c1 = queries[i][1], r2 = queries[i][2], c2 = queries[i][3];
            long total = prefix[r2 + 1][c2 + 1] - prefix[r1][c2 + 1] - prefix[r2 + 1][c1];
            result[i] = ____;
        }
        return result;
    }
}`,
        solution: `import java.util.*;

class Solution {
    public long[] solution(int[][] grid, int[][] queries) {
        int rows = grid.length;
        int cols = grid[0].length;
        long[][] prefix = new long[rows + 1][cols + 1];
        for (int r = 0; r < rows; r++) {
            for (int c = 0; c < cols; c++) {
                prefix[r + 1][c + 1] = grid[r][c] + prefix[r][c + 1] + prefix[r + 1][c] - prefix[r][c];
            }
        }
        long[] result = new long[queries.length];
        for (int i = 0; i < queries.length; i++) {
            int r1 = queries[i][0], c1 = queries[i][1], r2 = queries[i][2], c2 = queries[i][3];
            long total = prefix[r2 + 1][c2 + 1] - prefix[r1][c2 + 1] - prefix[r2 + 1][c1];
            result[i] = total + prefix[r1][c1];
        }
        return result;
    }
}`,
        explanation: "전체 누적합에서 위쪽과 왼쪽을 각각 빼면 겹치는 좌상단이 두 번 빠집니다. 그 부분을 한 번 더합니다. 시간 O(행×열+요청 수), 결과 제외 공간 O(행×열).",
      },
      {
        title: "장애 현황판 돌리기",
        type: "한 줄 수정",
        topic: "2차원 배열",
        prompt: "직사각형 현황판 grid를 시계 방향으로 90° 회전한 배열을 반환하세요. 새 배열의 행과 열 길이가 서로 바뀝니다. 잘못된 한 줄을 고치세요.",
        limits: "grid는 1×1~300×300. 각 값의 절댓값은 10⁹ 이하입니다.",
        parameters: ["int[][]"],
        returns: "int[][]",
        samples: [[[[[1,2,3],[4,5,6]]],[[4,1],[5,2],[6,3]]],[[[[1],[2],[3]]],[[3,2,1]]]],
        starter: `import java.util.*;

class Solution {
    public int[][] solution(int[][] grid) {
        int rows = grid.length;
        int cols = grid[0].length;
        int[][] rotated = new int[cols][rows];
        for (int r = 0; r < rows; r++) {
            for (int c = 0; c < cols; c++) {
                rotated[c][r] = grid[r][c];
            }
        }
        return rotated;
    }
}`,
        solution: `import java.util.*;

class Solution {
    public int[][] solution(int[][] grid) {
        int rows = grid.length;
        int cols = grid[0].length;
        int[][] rotated = new int[cols][rows];
        for (int r = 0; r < rows; r++) {
            for (int c = 0; c < cols; c++) {
                rotated[c][rows - 1 - r] = grid[r][c];
            }
        }
        return rotated;
    }
}`,
        explanation: "기존 열 c가 새 행이 됩니다. 기존 가장 아래 행이 새 첫 번째 열이 되므로 기존 행 r은 새 열 rows-1-r로 이동합니다. 시간과 결과 공간 O(행×열).",
      },
      {
        title: "마감 전에 끝낼 수 있는 최대 작업 수",
        type: "완성형",
        topic: "그리디, 최대 힙",
        prompt: "한 작업대에서 작업을 한 번에 하나씩 처리합니다. tasks의 각 [소요시간,마감]에 대해 시각 0부터 시작해 작업이 마감 시각까지 끝나야 인정됩니다. 작업 순서를 자유롭게 정할 때 최대 몇 개를 완료할 수 있나요?",
        limits: "작업 0~100,000개. 소요시간과 마감은 1~10⁹.",
        parameters: ["int[][]"],
        returns: "int",
        samples: [[[[[5,5],[4,6],[2,6],[1,7]]],3],[[[[6,5],[7,6]]],0]],
        starter: `import java.util.*;

class Solution {
    public int solution(int[][] tasks) {
        // 여기에 풀이를 작성하세요.
        throw new UnsupportedOperationException("미작성");
    }
}`,
        solution: `import java.util.*;

class Solution {
    public int solution(int[][] tasks) {
        int[][] sorted = tasks.clone();
        Arrays.sort(sorted, new Comparator<int[]>() {
            public int compare(int[] first, int[] second) {
                return Integer.compare(first[1], second[1]);
            }
        });
        PriorityQueue<Integer> chosen = new PriorityQueue<>(Comparator.reverseOrder());
        long total = 0;
        for (int[] task : sorted) {
            int duration = task[0];
            total += duration;
            chosen.add(duration);
            if (total > task[1]) {
                total -= chosen.remove();
            }
        }
        return chosen.size();
    }
}`,
        explanation: "마감이 빠른 순으로 선택 후보를 늘리면서 현재 마감을 넘기면 가장 오래 걸리는 작업 하나를 뺍니다. 같은 작업 수를 가능한 작은 총시간으로 유지해 이후 작업을 더 담을 수 있습니다. 시간 O(n log n), 공간 O(n).",
      },
    ],
  },
  {
    "title": "코드 읽기와 구현 · 추가 연습",
    "problems": [
      {
        "title": "할인 적용 순서",
        "type": "빈칸 채우기",
        "topic": "헬퍼 함수, 조건",
        "prompt": "정가의 10%를 정수 내림해 할인합니다. 할인 후 금액에서 쿠폰을 적용하되 0원보다 작아지지 않게 하세요. 기존 헬퍼 두 개의 역할을 읽고 solution의 두 빈칸을 채우세요.",
        "limits": "price와 coupon은 0~1,000,000.",
        "parameters": [
          "int",
          "int"
        ],
        "returns": "int",
        "samples": [
          [
            [
              101,
              20
            ],
            71
          ],
          [
            [
              99,
              100
            ],
            0
          ],
          [
            [
              9,
              0
            ],
            9
          ]
        ],
        "starter": "class Solution {\n    private int afterDiscount(int price) {\n        return price - price / 10;\n    }\n\n    private int afterCoupon(int price, int coupon) {\n        return Math.max(0, price - coupon);\n    }\n\n    public int solution(int price, int coupon) {\n        int discounted = ____;\n        return ____;\n    }\n}",
        "solution": "class Solution {\n    private int afterDiscount(int price) {\n        return price - price / 10;\n    }\n\n    private int afterCoupon(int price, int coupon) {\n        return Math.max(0, price - coupon);\n    }\n\n    public int solution(int price, int coupon) {\n        int discounted = afterDiscount(price);\n        return afterCoupon(discounted, coupon);\n    }\n}",
        "explanation": "할인액 자체를 내림하므로 price * 9 / 10으로 계산하면 101원 같은 경우 결과가 달라집니다. 할인된 금액을 쿠폰 함수로 전달합니다."
      },
      {
        "title": "배송 묶음 교체",
        "type": "한 줄 수정",
        "topic": "반복문, 경계값",
        "prompt": "물품을 주어진 순서 그대로 상자에 담습니다. 다음 물품이 현재 상자의 용량을 넘기면 새 상자에 담으세요. 상자 개수를 반환하는 코드에서 잘못된 한 줄을 고치세요.",
        "limits": "weights의 길이 0~100,000. 각 무게는 1~capacity, capacity는 1~1,000,000.",
        "parameters": [
          "int[]",
          "int"
        ],
        "returns": "int",
        "samples": [
          [
            [
              [
                2,
                3,
                1
              ],
              5
            ],
            2
          ],
          [
            [
              [
                5,
                5,
                5
              ],
              5
            ],
            3
          ],
          [
            [
              [],
              4
            ],
            0
          ],
          [
            [
              [
                1,
                1
              ],
              4
            ],
            1
          ]
        ],
        "starter": "class Solution {\n    public int solution(int[] weights, int capacity) {\n        if (weights.length == 0) return 0;\n        int boxes = 1;\n        int used = 0;\n        for (int weight : weights) {\n            if (used + weight >= capacity) {\n                boxes++;\n                used = 0;\n            }\n            used += weight;\n        }\n        return boxes;\n    }\n}",
        "solution": "class Solution {\n    public int solution(int[] weights, int capacity) {\n        if (weights.length == 0) return 0;\n        int boxes = 1;\n        int used = 0;\n        for (int weight : weights) {\n            if (used + weight > capacity) {\n                boxes++;\n                used = 0;\n            }\n            used += weight;\n        }\n        return boxes;\n    }\n}",
        "explanation": "정확히 용량을 채우는 물품은 현재 상자에 들어갑니다. 용량을 초과할 때만 새 상자를 열어야 하며, 빈 목록은 상자 0개입니다."
      },
      {
        "title": "장애 감지 창",
        "type": "빈칸 채우기",
        "topic": "슬라이딩 윈도우",
        "prompt": "errors는 분마다 발생한 오류 수입니다. 연속 width분의 오류 합이 threshold 이상인 첫 번째 구간의 시작 인덱스를 반환하세요. 해당 구간이 없으면 -1입니다. 합계 갱신 코드의 두 빈칸을 채우세요.",
        "limits": "길이 1~100,000. width는 1~errors.length. 오류 수와 threshold는 0~1,000,000,000.",
        "parameters": [
          "int[]",
          "int",
          "int"
        ],
        "returns": "int",
        "samples": [
          [
            [
              [
                1,
                3,
                2,
                5
              ],
              2,
              7
            ],
            2
          ],
          [
            [
              [
                4,
                1
              ],
              1,
              4
            ],
            0
          ],
          [
            [
              [
                1,
                2,
                3
              ],
              2,
              9
            ],
            -1
          ],
          [
            [
              [
                1000000000,
                1000000000,
                1000000000
              ],
              3,
              1000000000
            ],
            0
          ]
        ],
        "starter": "class Solution {\n    public int solution(int[] errors, int width, int threshold) {\n        long sum = 0;\n        for (int end = 0; end < errors.length; end++) {\n            sum += errors[end];\n            if (end >= width) sum -= ____;\n            if (end + 1 >= width && sum >= threshold) return ____;\n        }\n        return -1;\n    }\n}",
        "solution": "class Solution {\n    public int solution(int[] errors, int width, int threshold) {\n        long sum = 0;\n        for (int end = 0; end < errors.length; end++) {\n            sum += errors[end];\n            if (end >= width) sum -= errors[end - width];\n            if (end + 1 >= width && sum >= threshold) return end - width + 1;\n        }\n        return -1;\n    }\n}",
        "explanation": "새 분을 더하고 창을 벗어난 분을 빼면 매번 width개의 합을 다시 계산할 필요가 없습니다. 배열 인덱스는 0부터 시작하고 큰 합을 위해 long을 씁니다. 시간 O(n)."
      },
      {
        "title": "상담 대기열 재현",
        "type": "함수 작성",
        "topic": "큐, 이벤트 처리",
        "prompt": "commands를 순서대로 처리하세요. 양수는 상담 번호 추가, 0은 대기열 맨 앞 번호의 상담 완료, 음수 -x는 대기열에 있는 x의 취소입니다. 대기열이 비었거나 없는 번호를 취소하면 건너뜁니다. 완료된 번호만 서비스 순서대로 반환하세요.",
        "limits": "commands 길이 0~100,000. 번호는 1~1,000,000. 각 양수 번호는 한 번만 등장합니다.",
        "parameters": [
          "int[]"
        ],
        "returns": "int[]",
        "samples": [
          [
            [
              [
                10,
                20,
                -10,
                0,
                30,
                0
              ]
            ],
            [
              20,
              30
            ]
          ],
          [
            [
              [
                0,
                -7,
                7,
                8,
                0,
                -7,
                0,
                0
              ]
            ],
            [
              7,
              8
            ]
          ],
          [
            [
              [
                4,
                -4,
                0
              ]
            ],
            []
          ]
        ],
        "starter": "import java.util.*;\n\nclass Solution {\n    public int[] solution(int[] commands) {\n        throw new UnsupportedOperationException(\"미작성\");\n    }\n}",
        "solution": "import java.util.*;\n\nclass Solution {\n    public int[] solution(int[] commands) {\n        Set<Integer> waiting = new LinkedHashSet<>();\n        int[] served = new int[commands.length];\n        int count = 0;\n        for (int command : commands) {\n            if (command > 0) {\n                waiting.add(command);\n            } else if (command < 0) {\n                waiting.remove(-command);\n            } else if (!waiting.isEmpty()) {\n                Iterator<Integer> next = waiting.iterator();\n                served[count++] = next.next();\n                next.remove();\n            }\n        }\n        return Arrays.copyOf(served, count);\n    }\n}",
        "explanation": "삽입 순서를 보존하는 집합은 번호로 취소하면서도 가장 먼저 삽입된 고객을 꺼낼 수 있습니다. 취소는 결과에 넣지 않습니다. 평균 시간 O(n), 공간 O(n)."
      },
      {
        "title": "센서 온라인 시간",
        "type": "함수 작성",
        "topic": "정렬, 구간 병합",
        "prompt": "여러 관측 구간 [start, end)가 주어집니다. 한 센서라도 온라인이었던 총시간을 반환하세요. 겹치는 시간은 한 번만 세고 입력 순서는 보장되지 않습니다.",
        "limits": "intervals의 길이 0~100,000. 각 구간은 정확히 두 정수, 0 ≤ start < end ≤ 1,000,000,000.",
        "parameters": [
          "int[][]"
        ],
        "returns": "int",
        "samples": [
          [
            [
              [
                [
                  6,
                  9
                ],
                [
                  1,
                  5
                ],
                [
                  3,
                  7
                ]
              ]
            ],
            8
          ],
          [
            [
              [
                [
                  1,
                  10
                ],
                [
                  2,
                  4
                ],
                [
                  10,
                  12
                ],
                [
                  20,
                  21
                ]
              ]
            ],
            12
          ],
          [
            [
              []
            ],
            0
          ],
          [
            [
              [
                [
                  0,
                  2
                ],
                [
                  4,
                  6
                ]
              ]
            ],
            4
          ]
        ],
        "starter": "import java.util.*;\n\nclass Solution {\n    public int solution(int[][] intervals) {\n        throw new UnsupportedOperationException(\"미작성\");\n    }\n}",
        "solution": "import java.util.*;\n\nclass Solution {\n    public int solution(int[][] intervals) {\n        if (intervals.length == 0) return 0;\n        int[][] sorted = intervals.clone();\n        Arrays.sort(sorted, new Comparator<int[]>() {\n            public int compare(int[] first, int[] second) {\n                return Integer.compare(first[0], second[0]);\n            }\n        });\n        int start = sorted[0][0];\n        int end = sorted[0][1];\n        int total = 0;\n        for (int i = 1; i < sorted.length; i++) {\n            int[] range = sorted[i];\n            if (range[0] > end) {\n                total += end - start;\n                start = range[0];\n                end = range[1];\n            } else {\n                end = Math.max(end, range[1]);\n            }\n        }\n        return total + end - start;\n    }\n}",
        "explanation": "시작 시각순으로 정렬한 뒤 현재 구간의 끝을 늘립니다. 안쪽에 포함된 구간이 나와도 끝이 줄어들면 안 됩니다. 중간에 빈 시간이 나오면 직전 구간을 확정합니다. 시간 O(n log n)."
      }
    ]
  },
  {
    // 모의 3회는 목록 화면에서 모의고사끼리 모아 보여 준다. 풀이 기록이 회차 위치(배열 순서)로 저장되므로 맨 뒤에 붙인다
    title: '모의 3회',
    problems: [
      {
        title: "거래 코드 압축",
        type: "빈칸 채우기",
        topic: "문자열",
        prompt: "대문자로 된 거래 코드 문자열 codes에서 같은 글자가 이어지는 구간을 \"글자+개수\"로 줄이세요. 개수가 1이면 글자만 씁니다. 예를 들어 AAABCC는 A3BC2가 됩니다.",
        limits: "codes의 길이 0~100,000. 대문자 A~Z만 들어 있습니다.",
        parameters: ["String"],
        returns: "String",
        samples: [[["AAABCC"],"A3BC2"],[["ABC"],"ABC"],[["ZZZZZZZZZZZZ"],"Z12"],[[""],""]],
        starter: `class Solution {
    public String solution(String codes) {
        StringBuilder sb = new StringBuilder();
        int i = 0;
        while (i < codes.length()) {
            char c = codes.charAt(i);
            int j = i;
            while (j < codes.length() && ____) {
                j++;
            }
            sb.append(c);
            if (____) {
                sb.append(j - i);
            }
            i = j;
        }
        return sb.toString();
    }
}`,
        solution: `class Solution {
    public String solution(String codes) {
        StringBuilder sb = new StringBuilder();
        int i = 0;
        while (i < codes.length()) {
            char c = codes.charAt(i);
            int j = i;
            while (j < codes.length() && codes.charAt(j) == c) {
                j++;
            }
            sb.append(c);
            if (j - i > 1) {
                sb.append(j - i);
            }
            i = j;
        }
        return sb.toString();
    }
}`,
        explanation: "j를 같은 글자가 끝나는 곳까지 옮기면 구간 길이는 j - i입니다. 길이가 2 이상일 때만 숫자를 붙입니다. 개수가 10 이상이면 숫자가 두 자리 이상으로 붙습니다. 문자열을 +로 이어 붙이면 매번 새 문자열을 만들어 느려지므로 StringBuilder에 모읍니다. 시간 O(n).",
      },
      {
        title: "금액 범위 안의 거래 건수",
        type: "한 줄 수정",
        topic: "이분 탐색",
        prompt: "오름차순으로 정렬된 거래 금액 amounts에서 low 이상 high 이하인 거래가 몇 건인지 반환하세요. low가 high보다 크면 0입니다. 잘못된 한 줄을 고치세요.",
        limits: "amounts의 길이 0~200,000. 금액, low, high는 1~10⁹. 같은 금액이 여러 번 나올 수 있습니다.",
        parameters: ["int[]","int","int"],
        returns: "int",
        samples: [[[[1,3,3,5,8],3,5],3],[[[2,4],5,9],0],[[[7,7,7],7,7],3],[[[1,2,3],3,1],0]],
        starter: `class Solution {
    private int lowerBound(int[] values, int target) {
        int left = 0;
        int right = values.length;
        while (left < right) {
            int mid = (left + right) >>> 1;
            if (values[mid] < target) {
                left = mid + 1;
            } else {
                right = mid;
            }
        }
        return left;
    }

    public int solution(int[] amounts, int low, int high) {
        if (low > high) return 0;
        return lowerBound(amounts, high) - lowerBound(amounts, low);
    }
}`,
        solution: `class Solution {
    private int lowerBound(int[] values, int target) {
        int left = 0;
        int right = values.length;
        while (left < right) {
            int mid = (left + right) >>> 1;
            if (values[mid] < target) {
                left = mid + 1;
            } else {
                right = mid;
            }
        }
        return left;
    }

    public int solution(int[] amounts, int low, int high) {
        if (low > high) return 0;
        return lowerBound(amounts, high + 1) - lowerBound(amounts, low);
    }
}`,
        explanation: "lowerBound(x)는 x 이상인 첫 위치입니다. high 이하인 마지막 원소의 다음 위치는 high보다 큰 첫 위치, 곧 lowerBound(high + 1)입니다. lowerBound(high)를 쓰면 high와 같은 금액이 빠집니다. high는 10⁹ 이하라 high + 1이 int 범위를 넘지 않습니다. mid를 (left + right) >>> 1로 구하면 합이 int 범위를 넘어도 올바른 중간값이 나옵니다. 시간 O(log n).",
      },
      {
        title: "지점 간 최소 이송 시간",
        type: "완성형",
        topic: "다익스트라",
        prompt: "지점 0~n-1과 양방향 도로 roads가 있습니다. roads[i] = {a, b, t}는 a와 b 사이를 t분에 오갈 수 있다는 뜻입니다. start 지점에서 각 지점까지 가장 짧은 이송 시간을 배열로 반환하세요. 갈 수 없는 지점은 -1입니다.",
        limits: "n은 1~10,000. roads의 길이 0~50,000. t는 1~1,000. 같은 두 지점 사이에 도로가 여러 개 있을 수 있습니다.",
        parameters: ["int","int[][]","int"],
        returns: "int[]",
        samples: [[[4,[[0,1,4],[0,2,1],[2,1,2],[1,3,5]],0],[0,3,1,8]],[[3,[[0,1,7]],2],[-1,-1,0]],[[2,[[0,1,9],[1,0,3]],1],[3,0]]],
        starter: `import java.util.*;

class Solution {
    public int[] solution(int n, int[][] roads, int start) {
        throw new UnsupportedOperationException("미작성");
    }
}`,
        solution: `import java.util.*;

class Solution {
    public int[] solution(int n, int[][] roads, int start) {
        List<List<int[]>> graph = new ArrayList<>();
        for (int i = 0; i < n; i++) {
            graph.add(new ArrayList<int[]>());
        }
        for (int[] road : roads) {
            graph.get(road[0]).add(new int[]{road[1], road[2]});
            graph.get(road[1]).add(new int[]{road[0], road[2]});
        }
        int[] dist = new int[n];
        Arrays.fill(dist, Integer.MAX_VALUE);
        dist[start] = 0;
        PriorityQueue<int[]> queue = new PriorityQueue<>(new Comparator<int[]>() {
            public int compare(int[] first, int[] second) {
                return Integer.compare(first[1], second[1]);
            }
        });
        queue.offer(new int[]{start, 0});
        while (!queue.isEmpty()) {
            int[] current = queue.poll();
            int node = current[0];
            if (current[1] > dist[node]) continue;
            for (int[] edge : graph.get(node)) {
                int next = dist[node] + edge[1];
                if (next < dist[edge[0]]) {
                    dist[edge[0]] = next;
                    queue.offer(new int[]{edge[0], next});
                }
            }
        }
        for (int i = 0; i < n; i++) {
            if (dist[i] == Integer.MAX_VALUE) dist[i] = -1;
        }
        return dist;
    }
}`,
        explanation: "가중치가 모두 양수이므로 다익스트라를 씁니다. 우선순위 큐에서 거리가 가장 짧은 지점을 꺼내 이웃의 거리를 줄입니다. 이미 더 짧은 거리로 확정된 지점의 오래된 항목은 건너뜁니다. 최대 거리는 1,000 × 9,999로 int 범위 안입니다. 시간 O((n + m) log m).",
      },
      {
        title: "더 큰 거래가 나오기까지",
        type: "빈칸 채우기",
        topic: "단조 스택",
        prompt: "하루에 한 건씩 기록된 거래 금액 amounts가 있습니다. 각 날짜마다 그날보다 금액이 큰 거래가 처음 나올 때까지 며칠을 기다려야 하는지 배열로 반환하세요. 끝까지 나오지 않으면 0입니다.",
        limits: "amounts의 길이 0~200,000. 금액은 1~10⁹.",
        parameters: ["int[]"],
        returns: "int[]",
        samples: [[[[3,1,4,1,5]],[2,1,2,1,0]],[[[5,5,5]],[0,0,0]],[[[1,2,3,2,1]],[1,1,0,0,0]]],
        starter: `import java.util.*;

class Solution {
    public int[] solution(int[] amounts) {
        int n = amounts.length;
        int[] answer = new int[n];
        Deque<Integer> stack = new ArrayDeque<>();
        for (int i = 0; i < n; i++) {
            while (!stack.isEmpty() && ____) {
                int prev = stack.pop();
                answer[prev] = ____;
            }
            stack.push(i);
        }
        return answer;
    }
}`,
        solution: `import java.util.*;

class Solution {
    public int[] solution(int[] amounts) {
        int n = amounts.length;
        int[] answer = new int[n];
        Deque<Integer> stack = new ArrayDeque<>();
        for (int i = 0; i < n; i++) {
            while (!stack.isEmpty() && amounts[stack.peek()] < amounts[i]) {
                int prev = stack.pop();
                answer[prev] = i - prev;
            }
            stack.push(i);
        }
        return answer;
    }
}`,
        explanation: "스택에는 아직 더 큰 값을 만나지 못한 날짜를 쌓습니다. 스택 안의 금액은 위로 갈수록 작거나 같습니다. 오늘 금액이 맨 위 날짜보다 크면 그 날짜의 답이 정해지므로 꺼내면서 i - prev를 적습니다. 같은 금액은 \"큰 거래\"가 아니므로 <로 비교합니다. ArrayDeque의 push, pop, peek은 앞쪽(스택의 맨 위)을 다룹니다. 각 날짜는 한 번 들어가고 한 번 나오므로 시간 O(n).",
      },
      {
        title: "가장 긴 대칭 일련번호",
        type: "한 줄 수정",
        topic: "문자열, 중심 확장",
        prompt: "일련번호 문자열 s에서 앞뒤가 같은(회문) 연속 부분 문자열 중 가장 긴 것의 길이를 반환하세요. 잘못된 한 줄을 고치세요.",
        limits: "s의 길이 0~3,000. 소문자와 숫자만 들어 있습니다.",
        parameters: ["String"],
        returns: "int",
        samples: [[["abccba"],6],[["racecar"],7],[["ab12219"],4],[[""],0]],
        starter: `class Solution {
    private int expand(String s, int left, int right) {
        while (left >= 0 && right < s.length() && s.charAt(left) == s.charAt(right)) {
            left--;
            right++;
        }
        return right - left - 1;
    }

    public int solution(String s) {
        int best = 0;
        for (int i = 0; i < s.length(); i++) {
            best = Math.max(best, expand(s, i, i));
            best = Math.max(best, expand(s, i, i));
        }
        return best;
    }
}`,
        solution: `class Solution {
    private int expand(String s, int left, int right) {
        while (left >= 0 && right < s.length() && s.charAt(left) == s.charAt(right)) {
            left--;
            right++;
        }
        return right - left - 1;
    }

    public int solution(String s) {
        int best = 0;
        for (int i = 0; i < s.length(); i++) {
            best = Math.max(best, expand(s, i, i));
            best = Math.max(best, expand(s, i, i + 1));
        }
        return best;
    }
}`,
        explanation: "회문의 중심은 글자 하나(홀수 길이)이거나 두 글자 사이(짝수 길이)입니다. 원래 코드는 홀수 중심만 두 번 확인해 abccba 같은 짝수 길이 회문을 놓칩니다. 두 번째 호출을 expand(s, i, i + 1)로 바꾸면 두 글자 사이를 중심으로 확장합니다. 시간 O(n²).",
      },
      {
        title: "예산에 딱 맞는 상품 조합",
        type: "빈칸 채우기",
        topic: "비트마스크, 완전 탐색",
        prompt: "상품 가격 prices 중 하나 이상을 골라 합이 정확히 budget이 되는 조합의 수를 반환하세요. 가격이 같아도 서로 다른 상품이면 다른 조합입니다.",
        limits: "prices의 길이 1~20. 가격은 1~10⁹. budget은 1~2×10⁹.",
        parameters: ["int[]","int"],
        returns: "int",
        samples: [[[[1,2,3,4],5],2],[[[5,5,5],10],3],[[[1000000000,1000000000,1000000000],2000000000],3],[[[7],3],0]],
        starter: `class Solution {
    public int solution(int[] prices, int budget) {
        int n = prices.length;
        int count = 0;
        for (int mask = 1; mask < ____; mask++) {
            long sum = 0;
            for (int i = 0; i < n; i++) {
                if (____) {
                    sum += prices[i];
                }
            }
            if (sum == budget) {
                count++;
            }
        }
        return count;
    }
}`,
        solution: `class Solution {
    public int solution(int[] prices, int budget) {
        int n = prices.length;
        int count = 0;
        for (int mask = 1; mask < (1 << n); mask++) {
            long sum = 0;
            for (int i = 0; i < n; i++) {
                if ((mask & (1 << i)) != 0) {
                    sum += prices[i];
                }
            }
            if (sum == budget) {
                count++;
            }
        }
        return count;
    }
}`,
        explanation: "n개 상품을 고르는 모든 경우는 0부터 2ⁿ - 1까지의 정수(비트마스크)로 나타낼 수 있습니다. 빈 조합을 빼려고 mask는 1부터 셉니다. i번째 비트가 켜져 있으면 i번째 상품을 고른 것입니다. 10억짜리 상품 셋만 더해도 int 범위(약 21억)를 넘으므로 합은 long에 모읍니다. int로 더하면 넘친 값이 음수로 바뀌어 잘못 셀 수 있습니다. 시간 O(2ⁿ × n), n = 20이면 약 2천만 번입니다.",
      },
      {
        title: "꾸준히 오른 실적 기간",
        type: "완성형",
        topic: "최장 증가 부분 수열, 이분 탐색",
        prompt: "월별 실적 sales에서 순서를 유지한 채 몇 달을 골라, 고른 실적이 계속 커지도록(같으면 안 됨) 만들려고 합니다. 고를 수 있는 가장 많은 달의 수를 반환하세요.",
        limits: "sales의 길이 0~100,000. 실적은 -10⁹~10⁹.",
        parameters: ["int[]"],
        returns: "int",
        samples: [[[[10,9,2,5,3,7,101,18]],4],[[[3,3,3]],1],[[[-5,-1,0,4]],4],[[[]],0]],
        starter: `class Solution {
    public int solution(int[] sales) {
        throw new UnsupportedOperationException("미작성");
    }
}`,
        solution: `class Solution {
    public int solution(int[] sales) {
        int[] tails = new int[sales.length];
        int size = 0;
        for (int value : sales) {
            int left = 0;
            int right = size;
            while (left < right) {
                int mid = (left + right) >>> 1;
                if (tails[mid] < value) {
                    left = mid + 1;
                } else {
                    right = mid;
                }
            }
            tails[left] = value;
            if (left == size) {
                size++;
            }
        }
        return size;
    }
}`,
        explanation: "tails[k]는 길이 k + 1인 증가 수열이 끝날 수 있는 가장 작은 값입니다. 새 값마다 value 이상인 첫 위치를 이분 탐색해 그 자리를 바꿉니다. 끝에 붙으면 길이가 1 늘어납니다. 같은 값은 증가가 아니므로 value 이상(lower bound) 위치를 찾습니다. 모든 쌍을 비교하는 O(n²) 풀이는 n = 100,000에서 너무 느립니다. 시간 O(n log n).",
      },
      {
        title: "구간별 최대 접속자 수",
        type: "빈칸 채우기",
        topic: "덱, 슬라이딩 윈도우 최댓값",
        prompt: "분 단위 접속자 수 users와 구간 길이 k가 있습니다. 길이 k인 연속 구간을 왼쪽부터 한 칸씩 옮기며 각 구간의 최대 접속자 수를 배열로 반환하세요.",
        limits: "users의 길이 1~200,000. 1 ≤ k ≤ users의 길이. 접속자 수는 0~10⁹.",
        parameters: ["int[]","int"],
        returns: "int[]",
        samples: [[[[1,3,1,2,0,5],3],[3,3,2,5]],[[[4,4,4],1],[4,4,4]],[[[9,8,7,6],4],[9]]],
        starter: `import java.util.*;

class Solution {
    public int[] solution(int[] users, int k) {
        int n = users.length;
        int[] answer = new int[n - k + 1];
        Deque<Integer> deque = new ArrayDeque<>();
        for (int i = 0; i < n; i++) {
            if (!deque.isEmpty() && ____) {
                deque.pollFirst();
            }
            while (!deque.isEmpty() && users[deque.peekLast()] <= users[i]) {
                deque.pollLast();
            }
            deque.offerLast(i);
            if (i >= k - 1) {
                answer[i - k + 1] = ____;
            }
        }
        return answer;
    }
}`,
        solution: `import java.util.*;

class Solution {
    public int[] solution(int[] users, int k) {
        int n = users.length;
        int[] answer = new int[n - k + 1];
        Deque<Integer> deque = new ArrayDeque<>();
        for (int i = 0; i < n; i++) {
            if (!deque.isEmpty() && deque.peekFirst() <= i - k) {
                deque.pollFirst();
            }
            while (!deque.isEmpty() && users[deque.peekLast()] <= users[i]) {
                deque.pollLast();
            }
            deque.offerLast(i);
            if (i >= k - 1) {
                answer[i - k + 1] = users[deque.peekFirst()];
            }
        }
        return answer;
    }
}`,
        explanation: "덱에는 위치를 넣고, 앞에서 뒤로 갈수록 접속자 수가 작아지게 유지합니다. 새 값보다 작거나 같은 뒤쪽 위치는 다시 최댓값이 될 수 없어 버립니다. 맨 앞 위치가 구간 [i - k + 1, i]를 벗어나면(i - k 이하) 꺼냅니다. 그러면 맨 앞이 항상 현재 구간의 최댓값 위치입니다. 각 위치가 한 번씩 들어가고 나오므로 시간 O(n).",
      },
      {
        title: "예산 안의 최대 효과 캠페인",
        type: "한 줄 수정",
        topic: "동적 계획법, 0/1 배낭",
        prompt: "캠페인 i는 costs[i]만큼 비용이 들고 effects[i]만큼 효과가 납니다. 각 캠페인은 한 번만 실행할 수 있습니다. 총비용이 budget 이하가 되도록 골랐을 때 효과 합의 최댓값을 반환하세요. 잘못된 한 줄을 고치세요.",
        limits: "캠페인 수 1~100. 비용은 1~10,000. 효과는 1~10,000. budget은 0~100,000.",
        parameters: ["int[]","int[]","int"],
        returns: "int",
        samples: [[[[2],[3],4],3],[[[3,4,5],[4,5,6],9],11],[[[6,7],[10,20],5],0]],
        starter: `class Solution {
    public int solution(int[] costs, int[] effects, int budget) {
        int[] dp = new int[budget + 1];
        for (int i = 0; i < costs.length; i++) {
            for (int b = costs[i]; b <= budget; b++) {
                dp[b] = Math.max(dp[b], dp[b - costs[i]] + effects[i]);
            }
        }
        return dp[budget];
    }
}`,
        solution: `class Solution {
    public int solution(int[] costs, int[] effects, int budget) {
        int[] dp = new int[budget + 1];
        for (int i = 0; i < costs.length; i++) {
            for (int b = budget; b >= costs[i]; b--) {
                dp[b] = Math.max(dp[b], dp[b - costs[i]] + effects[i]);
            }
        }
        return dp[budget];
    }
}`,
        explanation: "dp[b]는 비용 b 이하로 얻는 최대 효과입니다. 1차원 배열 하나로 풀 때 비용을 작은 쪽부터 갱신하면, 같은 캠페인으로 방금 갱신한 dp[b - cost]를 다시 써서 한 캠페인을 여러 번 고른 셈이 됩니다(첫 예시에서 6이 나옵니다). 큰 비용부터 거꾸로 돌면 dp[b - cost]가 아직 이번 캠페인을 반영하기 전 값이라 한 번씩만 고릅니다. 시간 O(캠페인 수 × budget).",
      },
      {
        title: "사무실 최단 이동",
        type: "완성형",
        topic: "격자 BFS",
        prompt: "사무실 지도 grid에서 S는 출발점, E는 도착점, #은 지나갈 수 없는 벽, .은 빈칸입니다. 상하좌우로 한 칸씩 움직일 때 S에서 E까지 가장 적은 이동 횟수를 반환하세요. 갈 수 없으면 -1입니다.",
        limits: "grid의 행 수와 열 수 1~1,000. 모든 행의 길이가 같습니다. S와 E는 정확히 하나씩 있습니다.",
        parameters: ["String[]"],
        returns: "int",
        samples: [[[["S.#","..#","#.E"]],4],[[["S#E"]],-1],[[["SE"]],1],[[["S....","####.","E...."]],10]],
        starter: `import java.util.*;

class Solution {
    public int solution(String[] grid) {
        throw new UnsupportedOperationException("미작성");
    }
}`,
        solution: `import java.util.*;

class Solution {
    public int solution(String[] grid) {
        int rows = grid.length;
        int cols = grid[0].length();
        int[][] dist = new int[rows][cols];
        ArrayDeque<int[]> queue = new ArrayDeque<>();
        for (int r = 0; r < rows; r++) {
            Arrays.fill(dist[r], -1);
            for (int c = 0; c < cols; c++) {
                if (grid[r].charAt(c) == 'S') {
                    dist[r][c] = 0;
                    queue.offer(new int[]{r, c});
                }
            }
        }
        int[] dr = {1, -1, 0, 0};
        int[] dc = {0, 0, 1, -1};
        while (!queue.isEmpty()) {
            int[] cell = queue.poll();
            if (grid[cell[0]].charAt(cell[1]) == 'E') {
                return dist[cell[0]][cell[1]];
            }
            for (int d = 0; d < 4; d++) {
                int nr = cell[0] + dr[d];
                int nc = cell[1] + dc[d];
                if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
                if (grid[nr].charAt(nc) == '#' || dist[nr][nc] != -1) continue;
                dist[nr][nc] = dist[cell[0]][cell[1]] + 1;
                queue.offer(new int[]{nr, nc});
            }
        }
        return -1;
    }
}`,
        explanation: "한 번 움직일 때 비용이 모두 1이므로 BFS로 가까운 칸부터 방문하면 처음 E에 닿은 거리가 최단 거리입니다. 큐에 넣을 때 거리를 적어 같은 칸을 두 번 넣지 않습니다. 재귀 DFS로 경로를 모두 찾으면 시간이 크게 늘고 100만 칸에서 스택이 넘칠 수 있습니다. 시간 O(행 × 열).",
      },
    ],
  },
];

// 풀이 기록은 회차 위치(배열 순서)로 저장해 배열 순서를 바꿀 수 없다.
// 목록, 회차 메뉴, 이전·다음 이동은 모의고사를 먼저 모은 이 순서를 따른다
const isMock = set => set.title.startsWith('모의');
export const COS_MOCK_COUNT = COS_PRO_SETS.filter(isMock).length;
export const COS_SET_ORDER = COS_PRO_SETS.map((_, index) => index)
  .sort((a, b) => Number(isMock(COS_PRO_SETS[b])) - Number(isMock(COS_PRO_SETS[a])) || a - b);
