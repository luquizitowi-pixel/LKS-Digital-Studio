"""Armazenamento S3 de teste (moto), que confere a assinatura de cada pedido. Imprime o endereço e uma chave para cada balde."""
import json, os, sys
sys.path[:] = [p for p in sys.path if p not in ('', os.path.dirname(os.path.abspath(__file__)))]
os.environ['INITIAL_NO_AUTH_ACTION_COUNT'] = '14'
import boto3
from moto.server import ThreadedMotoServer
server = ThreadedMotoServer(ip_address='127.0.0.1', port=0, verbose=False); server.start()
url = 'http://%s:%d' % server.get_host_and_port()
make = lambda name: boto3.client(name, endpoint_url=url, aws_access_key_id='x', aws_secret_access_key='x', region_name='us-east-1')
s3, iam, keys = make('s3'), make('iam'), {}
buckets = {'sites': ['lks-sites'], 'copias': ['lks-copias'], 'novo': ['lks-novo']}
for who, names in buckets.items():  # 4 ações por usuário
    for n in names: s3.create_bucket(Bucket=n)
    iam.create_user(UserName=who)
    iam.put_user_policy(UserName=who, PolicyName='p', PolicyDocument=json.dumps({'Version': '2012-10-17', 'Statement': [{'Effect': 'Allow', 'Action': 's3:*', 'Resource': '*'}]}))
    k = iam.create_access_key(UserName=who)['AccessKey']; keys[who] = [k['AccessKeyId'], k['SecretAccessKey']]
for _ in range(2): s3.list_buckets()  # gasta as ações livres: daqui em diante só entra quem assina certo
print(json.dumps({'url': url, 'keys': keys}), flush=True)
sys.stdin.read()
