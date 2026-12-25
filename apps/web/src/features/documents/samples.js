// Fictional examples, used only for previewing templates.
const section = (title, ...lines) => ({ title, lines })
export const samples = {
  Campus: {
    name: "Anika Sharma",
    contact: "Kathmandu, Nepal  |  anika@career.example  |  github.com/anika-demo  |  anika.example",
    sections: [
      section(
        "Education",
        "Himalayan College of Engineering | Kathmandu, Nepal | 2022 – 2026",
        "Bachelor of Engineering in Computer Engineering, GPA 3.8/4.0",
        "Coursework: Computer Networks, Data Structures, Operating Systems, Database Systems",
      ),
      section(
        "Experience",
        "Software Engineering Intern | Riverstone Labs | Jun 2025 – Sep 2025",
        "- Built an order tracking API in Go and PostgreSQL for a pilot with 18 local retailers. Added request validation and idempotent retries to prevent duplicate orders.",
        "- Reduced the weekly reporting job from 14 minutes to 3 by batching queries and indexing the two most frequently filtered columns.",
        "- Wrote integration tests for 12 endpoints and documented the release process for the next intern.",
        "Teaching Assistant | Computing Society | Oct 2024 – May 2025",
        "- Led weekly Python labs for 42 first-year engineering students. Designed six practical exercises covering files, recursion and test-driven debugging.",
        "- Created a command-line feedback tool that returned failing test cases before each submission.",
      ),
      section(
        "Projects",
        "Trail Maps | TypeScript, React, IndexedDB | 2026",
        "- Designed an offline map viewer for hikers with intermittent connectivity. Cached route segments and saved elevation profiles on the device.",
        "- Tested the app on five Android phones and cut initial bundle size by 38% through lazy loading.",
        "Lab Queue | Python, FastAPI, Redis | 2025",
        "- Built a reservation service to coordinate access to 16 shared lab machines across four courses.",
        "- Added atomic bookings and automated expiry for idle reservations. Verified concurrent access with 200 simulated users.",
      ),
      section(
        "Leadership",
        "Open Source Club | Workshop Coordinator | 2024 – 2025",
        "- Organized three Git workshops and paired 24 students with mentors for their first contributions.",
      ),
      section(
        "Technical Skills",
        "Languages: Python, Go, TypeScript, SQL, C++",
        "Tools: Linux, Git, Docker, PostgreSQL, Redis, GitHub Actions",
        "Frameworks: React, FastAPI, Express",
      ),
    ],
  },
  Backend: {
    name: "Evan Brooks",
    contact: "Seattle, WA | evan@career.example | evan.example | github.com/evan-demo",
    sections: [
      section(
        "Summary",
        "Backend engineer with five years of experience building payment and inventory services in Go. Owns production systems from schema design through on-call support.",
      ),
      section(
        "Experience",
        "Backend Engineer | Pavilion Commerce | Apr 2023 – Present",
        "- Led the migration of checkout traffic from a single queue to partitioned workers processing 2.4 million orders per month. Cut peak processing time from 18 seconds to 5 seconds.",
        "- Designed a reconciliation service that matched payment records against internal orders. Reduced monthly manual reviews from 520 to 85 and documented the remaining exceptions.",
        "- Partnered with support engineers to publish a searchable incident timeline, shortening median investigation time by 26 minutes.",
        "- Mentored two engineers through their first service launches and coordinated weekly incident reviews.",
        "Software Engineer | Harborline Logistics | Jul 2021 – Mar 2023",
        "- Built inventory search endpoints used across 34 warehouses. Reduced p95 latency from 480 ms to 130 ms with query profiling and composite indexes.",
        "- Introduced contract tests for three carrier integrations. Detected five incompatible schema changes before release.",
        "- Automated local environment provisioning with Docker Compose and a shared database fixture.",
      ),
      section(
        "Selected Projects",
        "Ledger Replay | Go, Kafka, PostgreSQL | 2025",
        "- Created a deterministic replay tool to validate ledger changes using synthetic transactions. Compared final balances across 120 scenarios in continuous integration.",
        "Queue Lens | Prometheus, Grafana | 2024",
        "- Published a dashboard and runbook connecting message lag, consumer throughput and retry counts to service objectives.",
      ),
      section(
        "Education",
        "Pacific Institute of Technology | Seattle, WA | 2017 – 2021",
        "B.S. in Computer Science, concentration in distributed systems",
      ),
      section(
        "Skills",
        "Languages: Go, Python, SQL, TypeScript",
        "Infrastructure: Kubernetes, AWS, Terraform, Docker, GitHub Actions",
        "Data: PostgreSQL, Redis, Kafka, OpenTelemetry",
      ),
    ],
  },
  Systems: {
    name: "Samira Rai",
    contact: "Network & Security Engineer | Lalitpur, Nepal | samira@career.example | samira.example",
    sections: [
      section(
        "Profile",
        "Network engineer focused on reliable campus networks and defensive monitoring. Three years of experience supporting multi-site infrastructure and coordinating incident response.",
      ),
      section(
        "Technical Skills",
        "Networking: TCP/IP, DNS, DHCP, VLANs, OSPF, BGP, IPv6",
        "Operations: Linux, Python, Ansible, Wireshark, Grafana, Splunk",
        "Security: Access reviews, incident triage, log analysis, endpoint monitoring",
      ),
      section(
        "Experience",
        "Network Engineer | Pine Valley Education | Mar 2024 – Present",
        "- Maintained wired and wireless infrastructure for six campuses serving 3,200 students and staff. Standardized change reviews and post-deployment checks across all locations.",
        "- Consolidated health metrics from 180 switches into a common dashboard, giving the help desk a live view of device and link status.",
        "- Automated weekly configuration backups and verified restoration during quarterly recovery drills.",
        "- Coordinated migration of 450 managed devices to certificate-based Wi-Fi without interrupting classes.",
        "IT Support Analyst | Slate Health | Aug 2022 – Feb 2024",
        "- Triaged connectivity and account access issues for 420 employees across three offices. Documented recurring incidents and reduced repeat tickets by 22%.",
        "- Reconciled asset records with endpoint inventory and flagged 37 devices for overdue maintenance.",
      ),
      section(
        "Projects",
        "Campus Capacity Review | Python, Grafana | 2025",
        "- Compared wireless utilization by building and class schedule to identify 12 high-demand locations. Used the findings to prioritize upgrades within the annual equipment budget.",
        "Incident Handoff Log | SQLite, Flask | 2024",
        "- Built a searchable record of incidents, owners and pending actions for three rotating support shifts.",
      ),
      section(
        "Certifications",
        "Cisco Certified Network Associate (CCNA) | Cisco | 2024",
        "CompTIA Security+ | CompTIA | 2023",
      ),
      section("Education", "Valley College | B.E. in Computer Engineering | 2022"),
    ],
  },
}
