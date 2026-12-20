from __future__ import annotations

from pathlib import Path

from models import RawQuestion, RawQuestionGroup, RawTest

SAMPLE_SOURCE_ID = "sample-ets-demo-01"
SAMPLE_IMAGE_URL = "https://picsum.photos/id/180/800/500"


def _ensure_sample_mp3(tmp_dir: Path) -> str:
    """Create a short, valid MPEG-1 Layer III (MP3) silent audio file locally.

    Each 128kbps 44.1kHz stereo MPEG-1 Layer III frame is 417 bytes (~26ms).
    Writing 40 frames yields ~1 second of valid, playable MP3 audio (~16.6 KB).
    """
    tmp_dir.mkdir(parents=True, exist_ok=True)
    audio_path = tmp_dir / "sample_ets_demo.mp3"
    if not audio_path.exists():
        # MPEG-1 Layer 3, 128 kbps, 44100 Hz, Joint Stereo, no CRC: 0xFF 0xFB 0x90 0x64
        frame_header = bytes([0xFF, 0xFB, 0x90, 0x64])
        frame_body = bytes(413)
        single_frame = frame_header + frame_body
        audio_path.write_bytes(single_frame * 40)
    return str(audio_path)


def fetch_sample_tests() -> list[RawTest]:
    """Return a single ETS-style mini-test covering Parts 1 through 7."""
    crawler_root = Path(__file__).resolve().parent.parent
    sample_audio_path = _ensure_sample_mp3(crawler_root / "tmp")

    groups: list[RawQuestionGroup] = [
        # Part 1: Photographs
        RawQuestionGroup(
            part_number=1,
            order_index=1,
            audio_url=sample_audio_path,
            image_urls=[SAMPLE_IMAGE_URL],
            transcript=(
                "(A) A laptop computer has been placed on a wooden desk.\n"
                "(B) Several employees are gathered around a conference table.\n"
                "(C) Someone is wiping down a glass window.\n"
                "(D) A stack of folders is being carried out of the office."
            ),
            questions=[
                RawQuestion(
                    question_number=1,
                    content="Look at the photograph and choose the statement that best describes what you see.",
                    options={
                        "A": "(A)",
                        "B": "(B)",
                        "C": "(C)",
                        "D": "(D)",
                    },
                    correct_answer="A",
                )
            ],
        ),
        # Part 2: Question-Response
        RawQuestionGroup(
            part_number=2,
            order_index=2,
            audio_url=sample_audio_path,
            transcript=(
                "Question: Who is responsible for reviewing the quarterly budget proposal?\n"
                "(A) The finance director will look it over this afternoon.\n"
                "(B) Yes, the proposal was printed in color.\n"
                "(C) On the third floor near the elevator."
            ),
            questions=[
                RawQuestion(
                    question_number=2,
                    content="Mark your answer on your answer sheet.",
                    options={
                        "A": "(A)",
                        "B": "(B)",
                        "C": "(C)",
                    },
                    correct_answer="A",
                )
            ],
        ),
        # Part 3: Conversations
        RawQuestionGroup(
            part_number=3,
            order_index=3,
            audio_url=sample_audio_path,
            transcript=(
                "Woman: Hi David, have you heard back from the catering company about Friday's client luncheon?\n"
                "Man: Yes, they just sent the updated invoice. Unfortunately, they can't deliver the dessert platters until 12:30 because their main van is in the repair shop.\n"
                "Woman: That's cutting it close since our clients arrive at noon. Could you call the bakery across the street to see if they can provide pastries instead?\n"
                "Man: Good idea. I'll call them right after this morning's budget meeting."
            ),
            questions=[
                RawQuestion(
                    question_number=3,
                    content="What event are the speakers preparing for?",
                    options={
                        "A": "A staff training workshop",
                        "B": "A client luncheon",
                        "C": "An annual awards banquet",
                        "D": "A grand opening reception",
                    },
                    correct_answer="B",
                ),
                RawQuestion(
                    question_number=4,
                    content="Why is there a delay with the catering company?",
                    options={
                        "A": "They received the wrong address.",
                        "B": "An ingredient is out of stock.",
                        "C": "Their delivery vehicle is being repaired.",
                        "D": "Several kitchen workers are on leave.",
                    },
                    correct_answer="C",
                ),
                RawQuestion(
                    question_number=5,
                    content="What does the man say he will do next?",
                    options={
                        "A": "Contact a nearby bakery",
                        "B": "Reschedule the clients' arrival",
                        "C": "Pay the updated invoice",
                        "D": "Pick up the desserts himself",
                    },
                    correct_answer="A",
                ),
            ],
        ),
        # Part 4: Talks
        RawQuestionGroup(
            part_number=4,
            order_index=4,
            audio_url=sample_audio_path,
            transcript=(
                "Good morning, everyone. Before we begin today's warehouse safety orientation, "
                "I want to remind all new logistics staff about our updated badge policy. "
                "Starting next Monday, every employee must scan their ID badge both when entering "
                "the loading dock and when leaving for the day. This helps our security team maintain "
                "an accurate headcount in case of an emergency. If your badge does not scan properly, "
                "please stop by the human resources desk on the second floor before your shift begins."
            ),
            questions=[
                RawQuestion(
                    question_number=6,
                    content="Who is the intended audience for this announcement?",
                    options={
                        "A": "Security guards",
                        "B": "New warehouse staff",
                        "C": "Delivery truck drivers",
                        "D": "Human resources managers",
                    },
                    correct_answer="B",
                ),
                RawQuestion(
                    question_number=7,
                    content="What change will take effect next Monday?",
                    options={
                        "A": "The loading dock will close earlier.",
                        "B": "Safety helmets will be replaced.",
                        "C": "Employees must scan their badges twice a day.",
                        "D": "Shift schedules will be posted online.",
                    },
                    correct_answer="C",
                ),
                RawQuestion(
                    question_number=8,
                    content="Where should listeners go if they have trouble with their ID badge?",
                    options={
                        "A": "The main reception lobby",
                        "B": "The warehouse supervisor's office",
                        "C": "The security checkpoint",
                        "D": "The human resources desk",
                    },
                    correct_answer="D",
                ),
            ],
        ),
        # Part 5: Incomplete Sentences
        RawQuestionGroup(
            part_number=5,
            order_index=5,
            questions=[
                RawQuestion(
                    question_number=9,
                    content=(
                        "All expense reports must be submitted to the accounting department "
                        "with original receipts _______ five business days of travel."
                    ),
                    options={
                        "A": "within",
                        "B": "among",
                        "C": "between",
                        "D": "along",
                    },
                    correct_answer="A",
                )
            ],
        ),
        # Part 6: Text Completion
        RawQuestionGroup(
            part_number=6,
            order_index=6,
            passage_html=(
                "<p><strong>To:</strong> All Marketing Staff<br/>"
                "<strong>From:</strong> Elena Rostova, VP of Marketing<br/>"
                "<strong>Subject:</strong> Q3 Campaign Launch</p>"
                "<p>Thank you all for your dedication over the past two months. Thanks to your "
                "hard work, our new product launch campaign is scheduled to go live on October 1. "
                "The creative assets have already been approved by our legal team and are ready for "
                "<strong>[10]</strong> across all digital channels.</p>"
                "<p><strong>[11]</strong> Please review the final media calendar shared in the "
                "team folder and flag any scheduling conflicts by Thursday at 5:00 P.M.</p>"
            ),
            questions=[
                RawQuestion(
                    question_number=10,
                    content="Choose the best word to fill in blank [10].",
                    options={
                        "A": "distribute",
                        "B": "distribution",
                        "C": "distributing",
                        "D": "distributed",
                    },
                    correct_answer="B",
                ),
                RawQuestion(
                    question_number=11,
                    content="Choose the best sentence to insert in blank [11].",
                    options={
                        "A": "However, the previous campaign did not meet our sales forecast.",
                        "B": "Our office will remain closed during the national holiday.",
                        "C": "Before the rollout begins, we need one final check of the timeline.",
                        "D": "Please submit your vacation requests to your direct supervisor.",
                    },
                    correct_answer="C",
                ),
            ],
        ),
        # Part 7: Reading Comprehension
        RawQuestionGroup(
            part_number=7,
            order_index=7,
            passage_html=(
                "<div class='memo'>"
                "<h3>MEMORANDUM</h3>"
                "<p><strong>Date:</strong> May 14<br/>"
                "<strong>To:</strong> All Harborview Tech Employees<br/>"
                "<strong>From:</strong> Facilities Management<br/>"
                "<strong>Subject:</strong> Underground Parking Garage Maintenance</p>"
                "<p>From Monday, May 19, through Wednesday, May 21, Level B2 of the underground "
                "parking garage will be closed for surface resurfacing and lighting upgrades. "
                "During this three-day period, Level B1 will remain open exclusively for carpool "
                "vehicles and visitors with pre-registered passes.</p>"
                "<p>Employees who normally park on Level B2 may use the Eastside Public Lot on "
                "Cedar Avenue at no charge by showing their Harborview Tech ID card at the gate. "
                "A complimentary shuttle bus will run between the Eastside Public Lot and our main "
                "entrance every 15 minutes from 7:00 A.M. to 7:00 P.M.</p>"
                "</div>"
            ),
            questions=[
                RawQuestion(
                    question_number=12,
                    content="What is the main purpose of the memorandum?",
                    options={
                        "A": "To announce a new carpool incentive program",
                        "B": "To inform staff about temporary parking garage closures",
                        "C": "To explain how to apply for a visitor parking pass",
                        "D": "To advertise a new shuttle route to downtown",
                    },
                    correct_answer="B",
                ),
                RawQuestion(
                    question_number=13,
                    content="What is indicated about the Eastside Public Lot?",
                    options={
                        "A": "It is only available to pre-registered visitors.",
                        "B": "It requires employees to pay a discounted daily fee.",
                        "C": "It is free for Harborview Tech staff with a company ID.",
                        "D": "It is located directly underneath the main entrance.",
                    },
                    correct_answer="C",
                ),
                RawQuestion(
                    question_number=14,
                    content="Who is permitted to park on Level B1 on May 20?",
                    options={
                        "A": "Carpool drivers and approved visitors",
                        "B": "Facilities maintenance contractors only",
                        "C": "All employees arriving before 7:00 A.M.",
                        "D": "Shuttle bus operators",
                    },
                    correct_answer="A",
                ),
            ],
        ),
    ]

    demo_test = RawTest(
        source_id=SAMPLE_SOURCE_ID,
        title="ETS Mini-Test Demo 01 (Part 1 - Part 7)",
        test_type="mini_test",
        year=2025,
        status="published",
        groups=groups,
    )
    return [demo_test]
