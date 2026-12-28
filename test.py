"""Run with Python 3.10+ and a JDK. Exercise the real console entry point."""
import subprocess
import tempfile
from pathlib import Path

root = Path(__file__).resolve().parent
with tempfile.TemporaryDirectory() as temp:
    directory = Path(temp)
    def run(data, menu='1\n2\n3\n0\n'):
        path = directory / 'input.txt'
        if data is not None:
            path.write_text(data, encoding='utf-8')
        return subprocess.run(['java','-Dfile.encoding=UTF-8',str(root/'Ledger.java'),str(path)],
                              cwd=temp, input=menu, text=True, capture_output=True, timeout=30)

    assert run(None).returncode == 1
    normal = run((root/'transactions.txt').read_text(), 'a\n1\n2\n3\n4\n0\n')
    assert normal.returncode == 0, normal.stderr
    report = (directory/'monthly_report.txt').read_text(encoding='utf-8')
    assert 'Invalid choice!' in normal.stdout
    for expected in ('Valid rows: 20', 'Average: 1,300.00', 'Flags: 3','Day 3  02:00',
                     'Largest: Day 8  14:00', '8,700.00', 'Day 10  05:00', 'Line 21: Hour', 'Line 22: Amount'):
        assert expected in report, report
    for category, value in zip(['Market','Restaurant','Online','Fuel','Electronics'],
                               ['2,465.00','1,885.00','6,400.00','4,250.00','11,000.00']):
        assert f'{category:<12} {value} TL' in report
    invalid = run('1 abc Market 5\n5 3 Travel 50\n32 9 Market 420\n21 10 Market\n').stdout
    for i in range(1,5):
        assert f'Line {i}:' in invalid
    assert 'No transactions' in run('').stdout
    assert 'Limit reached' in run('1 2 Fuel 1\n'*105).stdout
    assert 'Flags: 1' in run('1 5 Fuel 1000\n2 5 Fuel 1000.01\n3 6 Fuel 1200').stdout
    assert 'Flags: 0' in run('1 8 Fuel 900\n2 8 Fuel 100\n3 8 Fuel 100\n4 8 Fuel 100').stdout
    print('All console checks passed.')
