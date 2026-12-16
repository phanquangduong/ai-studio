# Hướng dẫn cho AI agent tạo video

Agent chỉ viết `projects/<id>/project.json`, không viết code React.
Schema máy đọc được: `docs/project.schema.json` (`npm run schema`). Mẫu đầy đủ: `projects/thay-boi-xem-voi/project.json`.

## Quy trình
1. Phân tích truyện, viết kịch bản và storyboard (mỗi cảnh: chuyện gì xảy ra, ai nói, máy quay nhìn đâu).
2. Chọn asset **trong danh sách dưới**. Nếu thiếu (nhân vật, đạo cụ, môi trường), báo cho người dùng, không thay bằng thứ khác.
3. Viết `project.json`.
4. `npm run generate -- <id>` (tạo giọng, kiểm tra, render). Sửa theo thông báo lỗi.
5. Soát hình: `npm run movie -- <id> --stills=30,200 --scale=0.5`.

## Asset có sẵn
- Nhân vật: `thay-mot` (thầy râu trắng), `thay-hai` (nón lá, râu đen), `thay-ba` (khăn xanh, cao), `be-ti` (trẻ em, mắt mở)
- Môi trường: `village`, `paper` (phông tiêu đề / kết)
- Đạo cụ: `elephant`, `tree`, `basket`
- Âm thanh (`assets/audio/`): `music`, `whoosh`, `pop`, `knock`, `chime`, `elephant`, `laugh` (đuôi `.wav`)
- Giọng: id từ `GET http://localhost:8000/api/voices?engine=vieneu`

## Preset
- action: idle breathing blink talk headTurn wave point raiseHand nod shakeHead shrug reach happy sad angry surprised confused laughing scared walk jump fall bounce turnAround
- camera: staticWide medium closeUp extremeCloseUp dollyIn dollyOut panLeft panRight tiltUp tiltDown tracking parallax focusTransition shake
- transition: none paperWipe tornReveal paperFold maskReveal shapeMorph slide zoom parallax inkReveal collage
- title: title chapter keyword caption moral diagram

## Quy ước
- Toạ độ trên khung 1920x1080. Chân nhân vật đứng ở y 940..1020; cách nhau ít nhất 280.
- `at`: số giây trong cảnh, hoặc `{ "line": 1, "edge": "start", "offset": 0.5 }` để neo vào câu thoại.
- Thời lượng cảnh tự dài theo giọng đọc.
- `breathing`, `blink`, `idle`, miệng khi nói và `walk` khi di chuyển đã tự động.
- Mỗi cảnh một ý; đổi góc máy khi đổi người nói; không zoom liên tục; chữ chỉ để nhấn mạnh.
